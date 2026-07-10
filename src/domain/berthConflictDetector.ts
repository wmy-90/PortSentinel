import type { BerthStatus, VesselCall } from './types';

export type BerthConflictKind = 'double_booking' | 'unavailable_berth';

export interface BerthConflict {
  kind: BerthConflictKind;
  berthId: string;
  vessels: string[];
  detail: string;
}

function windowsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function detectBerthConflicts(calls: VesselCall[], berths: BerthStatus[]): BerthConflict[] {
  const conflicts: BerthConflict[] = [];

  const byBerth = new Map<string, VesselCall[]>();
  for (const call of calls) {
    if (!call.assignedBerth) continue;
    const list = byBerth.get(call.assignedBerth) ?? [];
    list.push(call);
    byBerth.set(call.assignedBerth, list);
  }

  for (const [berthId, berthCalls] of byBerth) {
    for (let i = 0; i < berthCalls.length; i++) {
      for (let j = i + 1; j < berthCalls.length; j++) {
        const a = berthCalls[i];
        const b = berthCalls[j];
        if (!a || !b) continue;
        if (windowsOverlap(Date.parse(a.eta), Date.parse(a.etd), Date.parse(b.eta), Date.parse(b.etd))) {
          conflicts.push({
            kind: 'double_booking',
            berthId,
            vessels: [a.vesselName, b.vesselName],
            detail: `${a.vesselName} and ${b.vesselName} are both assigned to ${berthId} with overlapping windows`,
          });
        }
      }
    }
  }

  const berthById = new Map(berths.map((b) => [b.id, b]));
  for (const call of calls) {
    if (!call.assignedBerth) continue;
    const berth = berthById.get(call.assignedBerth);
    if (!berth || berth.available) continue;
    // A null unavailableUntil means the outage is open-ended.
    const outageEnds = berth.unavailableUntil ? Date.parse(berth.unavailableUntil) : Number.POSITIVE_INFINITY;
    if (Date.parse(call.eta) < outageEnds) {
      conflicts.push({
        kind: 'unavailable_berth',
        berthId: berth.id,
        vessels: [call.vesselName],
        detail: `${call.vesselName} is assigned to ${berth.id}, which is unavailable ${
          berth.unavailableUntil ? `until ${berth.unavailableUntil}` : 'indefinitely'
        }`,
      });
    }
  }

  return conflicts;
}
