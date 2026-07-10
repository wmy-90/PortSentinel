import { describe, expect, it } from 'vitest';
import { BERTHED_SEEDS, TRANSIT_SEEDS } from '../../src/data/simFleet';
import { getTerminalTelemetry } from '../../src/data/terminalOps';
import { SHIPPING_LANES } from '../../src/domain/mapData';
import {
  LANE_PERIOD_MS,
  TRAIL_STEP_MS,
  positionAlongLane,
  simulateVessels,
} from '../../src/domain/simulation/vesselSim';
import { TERMINAL_ZONES, WAITING_ANCHORAGE } from '../../src/domain/vesselClassifier';

const AT = Date.parse('2026-07-10T06:00:00Z');

describe('simulateVessels', () => {
  it('is deterministic: same timestamp produces an identical fleet including trails', () => {
    expect(simulateVessels(AT)).toEqual(simulateVessels(AT));
  });

  it('has unique MMSIs across the fleet', () => {
    const fleet = simulateVessels(AT);
    expect(new Set(fleet.map((v) => v.mmsi)).size).toBe(fleet.length);
  });

  it('places every berthed seed inside its terminal band with berthed status', () => {
    const fleet = simulateVessels(AT);
    for (const seed of BERTHED_SEEDS) {
      const vessel = fleet.find((v) => v.mmsi === seed.mmsi)!;
      const zone = TERMINAL_ZONES[seed.terminal];
      expect(vessel.status).toBe('berthed');
      expect(vessel.location).toBe(seed.terminal);
      expect(vessel.lat).toBeGreaterThanOrEqual(zone.latMin);
      expect(vessel.lat).toBeLessThanOrEqual(zone.latMax);
      expect(vessel.lon).toBeGreaterThanOrEqual(zone.lonMin);
      expect(vessel.lon).toBeLessThanOrEqual(zone.lonMax);
    }
  });

  it('anchors exactly the simulated queue length inside the waiting anchorage', () => {
    const fleet = simulateVessels(AT);
    const waiting = fleet.filter((v) => v.status === 'waiting');
    const expected = Math.min(getTerminalTelemetry(new Date(AT)).vesselQueueLength, 6);
    expect(waiting).toHaveLength(expected);
    for (const vessel of waiting) {
      expect(vessel.location).toBe('anchorage');
      expect(vessel.lat).toBeGreaterThanOrEqual(WAITING_ANCHORAGE.latMin);
      expect(vessel.lat).toBeLessThanOrEqual(WAITING_ANCHORAGE.latMax);
      expect(vessel.lon).toBeGreaterThanOrEqual(WAITING_ANCHORAGE.lonMin);
      expect(vessel.lon).toBeLessThanOrEqual(WAITING_ANCHORAGE.lonMax);
    }
  });

  it('keeps the anchorage occupancy in sync with telemetry across the day', () => {
    for (let hour = 0; hour < 24; hour += 3) {
      const atMs = Date.parse(`2026-07-10T${String(hour).padStart(2, '0')}:00:00Z`);
      const waiting = simulateVessels(atMs).filter((v) => v.status === 'waiting');
      expect(waiting).toHaveLength(Math.min(getTerminalTelemetry(new Date(atMs)).vesselQueueLength, 6));
    }
  });

  it('moves transiting vessels along the lanes with speed, heading, and trails', () => {
    const fleet = simulateVessels(AT);
    const later = simulateVessels(AT + 2 * TRAIL_STEP_MS);
    for (const seed of TRANSIT_SEEDS) {
      const before = fleet.find((v) => v.mmsi === seed.mmsi)!;
      const after = later.find((v) => v.mmsi === seed.mmsi)!;
      expect(before.status).toBe('transiting');
      expect(before.sog).toBeGreaterThan(5);
      expect(before.heading).toBeDefined();
      expect(before.lat === after.lat && before.lon === after.lon).toBe(false);
      // Trail ends at the vessel's current position.
      const lastPoint = before.trail[before.trail.length - 1]!;
      expect(lastPoint[0]).toBeCloseTo(before.lat, 6);
      expect(lastPoint[1]).toBeCloseTo(before.lon, 6);
    }
  });

  it('never draws a trail across the end-of-lane wrap', () => {
    // Simulate one minute after each vessel wraps back to the lane start:
    // pre-wrap samples must be excluded, so no trail segment can span the
    // whole lane (~0.4 deg). One 60s step along the lane is ~0.01 deg.
    for (const seed of TRANSIT_SEEDS) {
      const nextLap = Math.ceil(AT / LANE_PERIOD_MS + seed.phaseOffset);
      const wrapAtMs = (nextLap - seed.phaseOffset) * LANE_PERIOD_MS;
      const fleet = simulateVessels(Math.round(wrapAtMs) + TRAIL_STEP_MS);
      const vessel = fleet.find((v) => v.mmsi === seed.mmsi)!;
      for (let i = 1; i < vessel.trail.length; i++) {
        const [lat1, lon1] = vessel.trail[i - 1]!;
        const [lat2, lon2] = vessel.trail[i]!;
        expect(Math.hypot(lat2 - lat1, lon2 - lon1)).toBeLessThan(0.03);
      }
    }
  });
});

describe('positionAlongLane', () => {
  const positions = SHIPPING_LANES[0]!.positions;

  it('matches the lane endpoints at phase 0 and 1', () => {
    const start = positionAlongLane(positions, 0);
    expect(start.lat).toBeCloseTo(positions[0]![0], 6);
    expect(start.lon).toBeCloseTo(positions[0]![1], 6);
    const end = positionAlongLane(positions, 1);
    const last = positions[positions.length - 1]!;
    expect(end.lat).toBeCloseTo(last[0], 6);
    expect(end.lon).toBeCloseTo(last[1], 6);
  });

  it('returns a normalized bearing', () => {
    const { bearingDeg } = positionAlongLane(positions, 0.5);
    expect(bearingDeg).toBeGreaterThanOrEqual(0);
    expect(bearingDeg).toBeLessThan(360);
  });
});
