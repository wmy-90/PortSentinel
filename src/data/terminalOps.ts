import { BERTH_CAPACITY } from '../domain/vesselClassifier';
import { TERMINAL_IDS } from '../domain/types';
import type { BerthStatus, TerminalId, TerminalTelemetry } from '../domain/types';

// SIMULATED DATASET. Public APIs do not expose internal Tuas terminal
// operations, so every value from this module must render with a
// <SourceTag variant="simulated"> label -- never "Live" (plan section 9).
export const DATA_SOURCE = 'simulated' as const;

const OCCUPIED_VESSELS: Record<string, string> = {
  B01: 'MV Nordic Star',
  B04: 'MV Eastern Promise',
  B05: 'MV Sea Lion',
  B07: 'MV Coral Crest',
  B10: 'MV Baltic Wind',
  B12: 'MV Golden Meridian',
  B15: 'MV Harbour Light',
  B16: 'MV Southern Cross',
  B19: 'MV Ocean Virtue',
  B21: 'MV Strait Pioneer',
};

function buildBerths(): BerthStatus[] {
  const berths: BerthStatus[] = [];
  let berthNumber = 1;
  for (const terminal of TERMINAL_IDS) {
    for (let slot = 0; slot < BERTH_CAPACITY[terminal]; slot++) {
      const id = `B${String(berthNumber).padStart(2, '0')}`;
      const assignedVessel = OCCUPIED_VESSELS[id] ?? null;
      berths.push({
        id,
        terminal,
        occupied: assignedVessel !== null,
        assignedVessel,
        available: true,
        unavailableUntil: null,
        delayHours: 0,
        craneCount: 3 + (berthNumber % 2),
        craneCapacityMovesPerHour: 28 + (berthNumber % 4) * 2,
      });
      berthNumber++;
    }
  }
  return berths;
}

export const BERTHS: BerthStatus[] = buildBerths();

// Smooth deterministic diurnal variation: same timestamp always produces the
// same telemetry, so tests and demo runs are reproducible. Shared with the
// weather and vessel simulators (src/domain/simulation).
export function diurnal(at: Date, base: number, amplitude: number, phaseHours: number): number {
  const hourOfDay = at.getUTCHours() + at.getUTCMinutes() / 60;
  return base + amplitude * Math.sin(((hourOfDay + phaseHours) / 24) * 2 * Math.PI);
}

function clampPct(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

const TERMINAL_BASE_OCCUPANCY: Record<TerminalId, number> = { T1: 68, T2: 74, T3: 82, T4: 76, T5: 55 };

export function getTerminalTelemetry(at: Date): TerminalTelemetry {
  const berthOccupancyPct = {} as Record<TerminalId, number>;
  for (const [index, terminal] of TERMINAL_IDS.entries()) {
    berthOccupancyPct[terminal] = clampPct(diurnal(at, TERMINAL_BASE_OCCUPANCY[terminal], 9, index * 3));
  }
  return {
    at: at.toISOString(),
    berthOccupancyPct,
    yardUtilisationPct: clampPct(diurnal(at, 63, 8, 5)),
    craneProductivityMovesPerHour: Math.round(diurnal(at, 30, 3, 11) * 10) / 10,
    vesselQueueLength: Math.max(0, Math.round(diurnal(at, 4, 2.4, 17))),
    reeferDwellHours: Math.round(diurnal(at, 24, 6, 8) * 10) / 10,
    equipmentAvailabilityPct: clampPct(diurnal(at, 94, 3, 2)),
  };
}
