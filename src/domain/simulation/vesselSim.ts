import { BERTHED_SEEDS, TRANSIT_SEEDS, WAITING_SEEDS } from '../../data/simFleet';
import { getTerminalTelemetry } from '../../data/terminalOps';
import { SHIPPING_LANES } from '../mapData';
import { TERMINAL_ZONES, classifyVessel } from '../vesselClassifier';
import type { Vessel } from '../types';

// Deterministic vessel simulator replacing the AIS stream. Pure function of
// wall-clock time: same atMs always yields the same fleet, including trails
// (sampled from the same position math at earlier timestamps), so the hook
// wrapper needs no accumulation state and StrictMode double-mounts are safe.

export const SIM_TICK_MS = 5_000;
export const TRAIL_POINTS = 10;
export const TRAIL_STEP_MS = 60_000;
// Carried over from the AIS trail logic: ignore sub-50m jitter.
export const TRAIL_MIN_MOVE_DEG = 0.0005;
// One full traverse of a TSS lane polyline.
export const LANE_PERIOD_MS = 45 * 60_000;
// Slow swing around the anchor point for waiting vessels.
const DRIFT_PERIOD_MS = 30 * 60_000;
const DRIFT_AMPLITUDE_DEG = 0.0015;
// Berth slots spread eastward along the terminal band.
const BERTH_LON_START = 103.616;
const BERTH_LON_SPACING = 0.007;

interface SimPosition {
  lat: number;
  lon: number;
  headingDeg: number | null;
}

export function positionAlongLane(
  positions: [number, number][],
  phase: number,
): { lat: number; lon: number; bearingDeg: number } {
  const clamped = Math.max(0, Math.min(1, phase));
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < positions.length - 1; i++) {
    const [lat1, lon1] = positions[i]!;
    const [lat2, lon2] = positions[i + 1]!;
    const len = Math.hypot(lat2 - lat1, lon2 - lon1);
    lengths.push(len);
    total += len;
  }
  let remaining = clamped * total;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]!;
    if (remaining <= len || i === lengths.length - 1) {
      const t = len === 0 ? 0 : Math.min(1, remaining / len);
      const [lat1, lon1] = positions[i]!;
      const [lat2, lon2] = positions[i + 1]!;
      const dLat = lat2 - lat1;
      const dLon = lon2 - lon1;
      const bearingDeg =
        (Math.atan2(dLon * Math.cos((lat1 * Math.PI) / 180), dLat) * 180) / Math.PI;
      return {
        lat: lat1 + dLat * t,
        lon: lon1 + dLon * t,
        bearingDeg: (bearingDeg + 360) % 360,
      };
    }
    remaining -= len;
  }
  const [lat, lon] = positions[positions.length - 1]!;
  return { lat, lon, bearingDeg: 0 };
}

const LANES = new Map(SHIPPING_LANES.map((lane) => [lane.id, lane.positions]));

function berthedPosition(seed: (typeof BERTHED_SEEDS)[number]): SimPosition {
  const zone = TERMINAL_ZONES[seed.terminal];
  return {
    lat: (zone.latMin + zone.latMax) / 2,
    lon: BERTH_LON_START + seed.slot * BERTH_LON_SPACING,
    headingDeg: 90,
  };
}

function waitingPosition(seed: (typeof WAITING_SEEDS)[number], atMs: number): SimPosition {
  const angle = (2 * Math.PI * atMs) / DRIFT_PERIOD_MS + seed.driftPhase;
  return {
    lat: seed.anchorLat + DRIFT_AMPLITUDE_DEG * Math.sin(angle),
    lon: seed.anchorLon + DRIFT_AMPLITUDE_DEG * Math.cos(angle),
    headingDeg: null,
  };
}

// Unwrapped lane progress; floor(rawPhase) identifies the current lap so
// trails never draw across the end-of-lane jump back to the start.
function transitRawPhase(seed: (typeof TRANSIT_SEEDS)[number], atMs: number): number {
  return atMs / LANE_PERIOD_MS + seed.phaseOffset;
}

function transitPosition(seed: (typeof TRANSIT_SEEDS)[number], atMs: number): SimPosition & { bearingDeg: number } {
  const positions = LANES.get(seed.laneId) ?? [];
  const raw = transitRawPhase(seed, atMs);
  const { lat, lon, bearingDeg } = positionAlongLane(positions, raw - Math.floor(raw));
  return { lat, lon, headingDeg: bearingDeg, bearingDeg };
}

// Past positions sampled at TRAIL_STEP_MS intervals plus the current one,
// oldest first, with sub-jitter moves filtered out.
function buildTrail(sample: (t: number) => { lat: number; lon: number; include: boolean }, atMs: number): [number, number][] {
  const trail: [number, number][] = [];
  for (let k = TRAIL_POINTS - 1; k >= 0; k--) {
    const point = sample(atMs - k * TRAIL_STEP_MS);
    if (!point.include) continue;
    const last = trail[trail.length - 1];
    if (last && Math.abs(point.lat - last[0]) < TRAIL_MIN_MOVE_DEG && Math.abs(point.lon - last[1]) < TRAIL_MIN_MOVE_DEG) {
      continue;
    }
    trail.push([point.lat, point.lon]);
  }
  return trail;
}

function makeVessel(
  seed: { mmsi: number; name: string },
  position: SimPosition,
  sog: number,
  navStatus: number,
  trail: [number, number][],
  atMs: number,
): Vessel {
  const heading = position.headingDeg === null ? undefined : Math.round(position.headingDeg);
  const { location, status } = classifyVessel(position.lat, position.lon, sog, navStatus);
  return {
    mmsi: seed.mmsi,
    name: seed.name,
    lat: position.lat,
    lon: position.lon,
    sog,
    cog: heading,
    heading,
    navStatus,
    typeCode: 70,
    destination: 'SG TUAS',
    location,
    status,
    lastSeen: new Date(atMs).toISOString(),
    trail,
  };
}

export function simulateVessels(atMs: number): Vessel[] {
  const vessels: Vessel[] = [];

  for (const seed of BERTHED_SEEDS) {
    const position = berthedPosition(seed);
    vessels.push(makeVessel(seed, position, 0, 5, [[position.lat, position.lon]], atMs));
  }

  // The anchorage holds exactly the simulated queue length, so the map count
  // always matches the "Vessels waiting" KPI derived from the same telemetry.
  const queueLength = getTerminalTelemetry(new Date(atMs)).vesselQueueLength;
  const waitingSeeds = WAITING_SEEDS.slice(0, Math.min(queueLength, WAITING_SEEDS.length));
  for (const seed of waitingSeeds) {
    const position = waitingPosition(seed, atMs);
    const trail = buildTrail((t) => ({ ...waitingPosition(seed, t), include: true }), atMs);
    vessels.push(makeVessel(seed, position, 0.3, 1, trail, atMs));
  }

  for (const seed of TRANSIT_SEEDS) {
    const position = transitPosition(seed, atMs);
    const currentLap = Math.floor(transitRawPhase(seed, atMs));
    const trail = buildTrail((t) => {
      const raw = transitRawPhase(seed, t);
      return { ...transitPosition(seed, t), include: Math.floor(raw) === currentLap };
    }, atMs);
    vessels.push(makeVessel(seed, position, seed.sog, 0, trail, atMs));
  }

  return vessels;
}
