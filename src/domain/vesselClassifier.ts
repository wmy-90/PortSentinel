import { TERMINAL_IDS } from './types';
import type { TerminalId, VesselLocation, VesselStatus } from './types';

interface Zone {
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
}

// Zones derived from port-operational-zones.geojson Tuas Terminal polygon:
// bounding box lat 1.210-1.281, lon 103.612-103.657, in 5 equal lat bands.
export const TERMINAL_ZONES: Record<TerminalId, Zone> = {
  T1: { latMin: 1.21, latMax: 1.224, lonMin: 103.612, lonMax: 103.657 },
  T2: { latMin: 1.224, latMax: 1.238, lonMin: 103.612, lonMax: 103.657 },
  T3: { latMin: 1.238, latMax: 1.252, lonMin: 103.612, lonMax: 103.657 },
  T4: { latMin: 1.252, latMax: 1.266, lonMin: 103.612, lonMax: 103.657 },
  T5: { latMin: 1.266, latMax: 1.281, lonMin: 103.612, lonMax: 103.657 },
};

// Western approach anchorage, directly west of Tuas Terminal.
export const WAITING_ANCHORAGE: Zone = {
  latMin: 1.15,
  latMax: 1.285,
  lonMin: 103.45,
  lonMax: 103.612,
};

export const BERTH_CAPACITY: Record<TerminalId, number> = { T1: 4, T2: 5, T3: 5, T4: 6, T5: 4 };

export interface VesselClassification {
  location: VesselLocation;
  status: VesselStatus;
}

export function classifyVessel(lat: number, lon: number, sog: number, navStatus?: number): VesselClassification {
  for (const terminal of TERMINAL_IDS) {
    const zone = TERMINAL_ZONES[terminal];
    if (lat >= zone.latMin && lat <= zone.latMax && lon >= zone.lonMin && lon <= zone.lonMax) {
      return { location: terminal, status: sog < 0.5 ? 'berthed' : 'manoeuvring' };
    }
  }
  if (
    lat >= WAITING_ANCHORAGE.latMin &&
    lat <= WAITING_ANCHORAGE.latMax &&
    lon >= WAITING_ANCHORAGE.lonMin &&
    lon <= WAITING_ANCHORAGE.lonMax
  ) {
    // Only classify as waiting if actually stationary, not just passing through.
    // navStatus 1 = At Anchor, 5 = Moored.
    const isAnchored = sog < 1.0 || navStatus === 1 || navStatus === 5;
    if (isAnchored) return { location: 'anchorage', status: 'waiting' };
  }
  return { location: 'transit', status: 'transiting' };
}

export function isCargoVessel(typeCode: number): boolean {
  return typeCode >= 70 && typeCode <= 89;
}

function isTerminalId(location: VesselLocation): location is TerminalId {
  return (TERMINAL_IDS as readonly string[]).includes(location);
}

interface ClassifiedVessel {
  status: VesselStatus;
  location: VesselLocation;
}

export function calcBerthOccupancy(vessels: ClassifiedVessel[]): Record<TerminalId, number> {
  const counts: Record<TerminalId, number> = { T1: 0, T2: 0, T3: 0, T4: 0, T5: 0 };
  for (const v of vessels) {
    if (v.status === 'berthed' && isTerminalId(v.location)) {
      counts[v.location]++;
    }
  }
  const occupancy = {} as Record<TerminalId, number>;
  for (const t of TERMINAL_IDS) {
    occupancy[t] = Math.min(100, Math.round((counts[t] / BERTH_CAPACITY[t]) * 100));
  }
  return occupancy;
}

export interface WaitMetrics {
  waitingCount: number;
  estimatedWaitHours: number;
  waitingVessels: string[];
}

// 3.5h per queued vessel, with a congestion multiplier once the queue passes
// the anchorage's comfortable capacity (7+ waiting).
export function estimateWaitHours(waitingCount: number): number {
  const congestionMultiplier = waitingCount > 6 ? 1.7 : 1.0;
  return Math.round(waitingCount * 3.5 * congestionMultiplier);
}

export function calcWaitMetrics(vessels: { status: VesselStatus; name: string }[]): WaitMetrics {
  const waiting = vessels.filter((v) => v.status === 'waiting');
  return {
    waitingCount: waiting.length,
    estimatedWaitHours: estimateWaitHours(waiting.length),
    waitingVessels: waiting.map((v) => v.name).slice(0, 5),
  };
}
