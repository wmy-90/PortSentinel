import { describe, expect, it } from 'vitest';
import { detectBerthConflicts } from '../../src/domain/berthConflictDetector';
import type { BerthStatus, VesselCall } from '../../src/domain/types';

function call(overrides: Partial<VesselCall> & Pick<VesselCall, 'id' | 'vesselName'>): VesselCall {
  return {
    eta: '2026-07-05T10:00:00Z',
    etd: '2026-07-05T14:00:00Z',
    assignedBerth: 'B01',
    cargo: { containers: 1000, reefers: 0, medicalContainers: 0, urgency: 'Normal', inventoryDependency: 'none' },
    delayHours: 0,
    status: 'scheduled',
    priority: 'Normal',
    ...overrides,
  };
}

function berth(overrides: Partial<BerthStatus> & Pick<BerthStatus, 'id'>): BerthStatus {
  return {
    terminal: 'T1',
    occupied: false,
    assignedVessel: null,
    available: true,
    unavailableUntil: null,
    delayHours: 0,
    craneCount: 3,
    craneCapacityMovesPerHour: 30,
    ...overrides,
  };
}

describe('detectBerthConflicts', () => {
  it('flags two calls with overlapping windows on the same berth', () => {
    const conflicts = detectBerthConflicts(
      [
        call({ id: 'C1', vesselName: 'MV Alpha', eta: '2026-07-05T10:00:00Z', etd: '2026-07-05T14:00:00Z' }),
        call({ id: 'C2', vesselName: 'MV Beta', eta: '2026-07-05T12:00:00Z', etd: '2026-07-05T16:00:00Z' }),
      ],
      [berth({ id: 'B01' })],
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ kind: 'double_booking', berthId: 'B01', vessels: ['MV Alpha', 'MV Beta'] });
  });

  it('accepts back-to-back windows without overlap', () => {
    const conflicts = detectBerthConflicts(
      [
        call({ id: 'C1', vesselName: 'MV Alpha', eta: '2026-07-05T10:00:00Z', etd: '2026-07-05T12:00:00Z' }),
        call({ id: 'C2', vesselName: 'MV Beta', eta: '2026-07-05T12:00:00Z', etd: '2026-07-05T14:00:00Z' }),
      ],
      [berth({ id: 'B01' })],
    );
    expect(conflicts).toHaveLength(0);
  });

  it('flags a call assigned to a berth that is unavailable at its ETA', () => {
    const conflicts = detectBerthConflicts(
      [call({ id: 'C1', vesselName: 'MV Alpha', eta: '2026-07-05T10:00:00Z' })],
      [berth({ id: 'B01', available: false, unavailableUntil: '2026-07-05T12:00:00Z' })],
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ kind: 'unavailable_berth', berthId: 'B01', vessels: ['MV Alpha'] });
  });

  it('accepts a call arriving after the outage ends', () => {
    const conflicts = detectBerthConflicts(
      [call({ id: 'C1', vesselName: 'MV Alpha', eta: '2026-07-05T13:00:00Z', etd: '2026-07-05T18:00:00Z' })],
      [berth({ id: 'B01', available: false, unavailableUntil: '2026-07-05T12:00:00Z' })],
    );
    expect(conflicts).toHaveLength(0);
  });

  it('treats a null unavailableUntil as an open-ended outage', () => {
    const conflicts = detectBerthConflicts(
      [call({ id: 'C1', vesselName: 'MV Alpha', eta: '2026-07-09T10:00:00Z', etd: '2026-07-09T18:00:00Z' })],
      [berth({ id: 'B01', available: false, unavailableUntil: null })],
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.detail).toContain('indefinitely');
  });

  it('ignores calls with no assigned berth', () => {
    const conflicts = detectBerthConflicts(
      [call({ id: 'C1', vesselName: 'MV Alpha', assignedBerth: null })],
      [berth({ id: 'B01', available: false })],
    );
    expect(conflicts).toHaveLength(0);
  });
});
