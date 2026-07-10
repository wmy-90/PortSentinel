import { describe, expect, it } from 'vitest';
import { getVesselCalls } from '../../src/data/vesselCalls';
import {
  EMPTY_FILTERS,
  buildVesselInterventions,
  buildVesselOpsRows,
  containersAtRisk,
  filterRows,
  matchLiveVessel,
  predictedDelayHours,
} from '../../src/domain/vesselOps';
import type { VesselOpsRow, VesselScenarioContext } from '../../src/domain/vesselOps';
import type { Vessel, VesselCall } from '../../src/domain/types';

const NOW = new Date('2026-07-05T04:00:00Z');
const CALLS = getVesselCalls(NOW);
const ROWS = buildVesselOpsRows(CALLS, [], 28);

const context: VesselScenarioContext = {
  inventoryDays: 2.3,
  weatherRisk: 'High',
  rerouteCost: 'Medium',
  alternatePort: 'Port Klang',
};

function rowById(id: string): VesselOpsRow {
  const row = ROWS.find((r) => r.call.id === id);
  if (!row) throw new Error(`Missing call ${id}`);
  return row;
}

describe('predictedDelayHours', () => {
  it('adds the port-wide berth wait for calls not yet alongside', () => {
    const arriving = CALLS.find((c) => c.status === 'arriving') as VesselCall;
    const berthed = CALLS.find((c) => c.status === 'berthed') as VesselCall;
    expect(predictedDelayHours(arriving, 28)).toBe(arriving.delayHours + 28);
    expect(predictedDelayHours(berthed, 28)).toBe(berthed.delayHours);
  });
});

describe('matchLiveVessel', () => {
  const live: Vessel[] = [
    {
      mmsi: 1,
      name: 'SEALINK MERIDIAN',
      lat: 1.22,
      lon: 103.62,
      sog: 0.2,
      location: 'T1',
      status: 'berthed',
      lastSeen: NOW.toISOString(),
      trail: [],
    },
  ];

  it('matches AIS names ignoring the MV prefix and case', () => {
    const meridian = CALLS.find((c) => c.id === 'C-001') as VesselCall;
    expect(matchLiveVessel(meridian, live)?.location).toBe('T1');
  });

  it('returns null when the vessel is not in the live feed', () => {
    const other = CALLS.find((c) => c.id === 'C-002') as VesselCall;
    expect(matchLiveVessel(other, live)).toBeNull();
  });
});

describe('filterRows', () => {
  it('returns everything with empty filters', () => {
    expect(filterRows(ROWS, EMPTY_FILTERS)).toHaveLength(ROWS.length);
  });

  it('widens across status chips (OR) and narrows across attribute chips (AND)', () => {
    const statuses = filterRows(ROWS, { ...EMPTY_FILTERS, statuses: ['berthed', 'waiting'] });
    expect(statuses.every((r) => r.call.status === 'berthed' || r.call.status === 'waiting')).toBe(true);
    expect(statuses.length).toBeGreaterThan(
      filterRows(ROWS, { ...EMPTY_FILTERS, statuses: ['waiting'] }).length,
    );

    const medicalReefer = filterRows(ROWS, { ...EMPTY_FILTERS, attributes: ['medical', 'reefer'] });
    expect(medicalReefer.every((r) => r.call.cargo.medicalContainers > 0 && r.call.cargo.reefers > 0)).toBe(true);
  });

  it('treats recorded delay hours as delayed even when status differs', () => {
    const delayed = filterRows(ROWS, { ...EMPTY_FILTERS, statuses: ['delayed'] });
    expect(delayed.some((r) => r.call.status !== 'delayed' && r.call.delayHours > 0)).toBe(true);
  });

  it('searches name, cargo description, and berth', () => {
    expect(filterRows(ROWS, { ...EMPTY_FILTERS, search: 'meridian' })).toHaveLength(1);
    expect(filterRows(ROWS, { ...EMPTY_FILTERS, search: 'B03' })).toHaveLength(3);
    expect(filterRows(ROWS, { ...EMPTY_FILTERS, search: 'no-such-vessel' })).toHaveLength(0);
  });
});

describe('containersAtRisk', () => {
  it('sums containers only for High/Critical cargo risk rows', () => {
    const atRisk = ROWS.filter((r) => r.cargoRisk.level === 'High' || r.cargoRisk.level === 'Critical');
    expect(atRisk.length).toBeGreaterThan(0);
    expect(containersAtRisk(ROWS)).toBe(atRisk.reduce((sum, r) => sum + r.call.cargo.containers, 0));
    expect(containersAtRisk([])).toBe(0);
  });

  it('grows when the port-wide wait grows', () => {
    const calm = containersAtRisk(buildVesselOpsRows(CALLS, [], 0));
    const congested = containersAtRisk(buildVesselOpsRows(CALLS, [], 48));
    expect(congested).toBeGreaterThanOrEqual(calm);
  });
});

describe('buildVesselInterventions', () => {
  it('returns three ranked options with a feasible recommendation first', () => {
    const ranked = buildVesselInterventions(rowById('C-001'), context);
    expect(ranked).toHaveLength(3);
    expect(ranked.map((r) => r.id).sort()).toEqual(['expedite', 'reroute', 'wait']);
    const recommended = ranked.find((r) => r.isRecommended);
    expect(recommended).toBeDefined();
    expect(recommended?.feasible).toBe(true);
    expect(ranked[0]?.isRecommended).toBe(true);
  });

  it('marks reroute infeasible when no alternate port exists', () => {
    const ranked = buildVesselInterventions(rowById('C-001'), { ...context, alternatePort: 'N/A' });
    expect(ranked.find((r) => r.id === 'reroute')?.feasible).toBe(false);
  });

  it('is deterministic for identical inputs', () => {
    const a = buildVesselInterventions(rowById('C-001'), context);
    const b = buildVesselInterventions(rowById('C-001'), context);
    expect(a).toEqual(b);
  });
});
