import { describe, expect, it } from 'vitest';
import { BUILT_IN_SCENARIOS, BASELINE_SCENARIO_NAME } from '../../src/data/scenarios';
import { INVENTORY_SKUS } from '../../src/data/cargoInventory';
import { getVesselCalls } from '../../src/data/vesselCalls';
import { buildInterventionQueue } from '../../src/domain/interventionQueue';
import { calcInventoryImpacts } from '../../src/domain/inventoryImpact';
import { deriveMetrics } from '../../src/domain/metrics';
import { DEFAULT_SIM } from '../../src/domain/scenario';
import { buildVesselOpsRows } from '../../src/domain/vesselOps';
import type { Scenario } from '../../src/domain/types';

const NOW = new Date('2026-07-05T04:00:00Z');
const typhoon = BUILT_IN_SCENARIOS.find((s) => s.name === 'Typhoon Yagi') as Scenario;
const live = BUILT_IN_SCENARIOS.find((s) => s.name === BASELINE_SCENARIO_NAME) as Scenario;

function queueFor(scenario: Scenario) {
  const derived = deriveMetrics({
    scenario,
    sim: DEFAULT_SIM,
    liveStrait: null,
    telemetry: null,
    disruptions: [],
    calls: [],
    berths: [],
  });
  const rows = buildVesselOpsRows(getVesselCalls(NOW), [], derived.metrics.estimatedWaitHours);
  return buildInterventionQueue({
    derived,
    rows,
    scenario,
    skuImpacts: calcInventoryImpacts(rows, INVENTORY_SKUS),
    now: NOW,
  });
}

describe('buildInterventionQueue', () => {
  it('produces risk, cold-chain, and weather alerts under Typhoon Yagi', () => {
    const queue = queueFor(typhoon);
    const ids = queue.map((q) => q.alert.id);
    expect(ids).toContain('ALERT-RISK');
    expect(ids).toContain('ALERT-COLDCHAIN-C-001');
    expect(ids).toContain('ALERT-WEATHER');
  });

  it('sorts Critical ahead of High and keeps ids stable', () => {
    const queue = queueFor(typhoon);
    expect(queue[0]?.alert.severity).toBe('Critical');
    expect(queue[0]?.alert.id).toBe('ALERT-COLDCHAIN-C-001');
    const again = queueFor(typhoon);
    expect(again.map((q) => q.alert.id)).toEqual(queue.map((q) => q.alert.id));
  });

  it('fills every required card field', () => {
    const item = queueFor(typhoon).find((q) => q.alert.id === 'ALERT-COLDCHAIN-C-001');
    expect(item).toBeDefined();
    const alert = item!.alert;
    expect(alert.title).toContain('MV Sealink Meridian');
    expect(alert.trigger.length).toBeGreaterThan(10);
    expect(alert.probabilityPct).toBeGreaterThan(0);
    expect(Number.isFinite(Date.parse(alert.predictedStart))).toBe(true);
    expect(alert.affectedVessels).toEqual(['MV Sealink Meridian']);
    expect(alert.affectedContainers).toBe(1840);
    expect(alert.confidencePct).toBeGreaterThan(0);
    expect(item!.options).toHaveLength(3);
    expect(item!.recommended?.feasible).toBe(true);
    expect(item!.inventorySummary).toContain('SKU');
  });

  it('is empty on a calm live baseline', () => {
    expect(queueFor(live)).toHaveLength(0);
  });
});
