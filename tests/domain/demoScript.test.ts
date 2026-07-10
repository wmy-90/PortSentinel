import { describe, expect, it } from 'vitest';
import { BUILT_IN_SCENARIOS, DEMO_SCENARIO_NAME } from '../../src/data/scenarios';
import { INVENTORY_SKUS } from '../../src/data/cargoInventory';
import { BERTHS } from '../../src/data/terminalOps';
import { getVesselCalls } from '../../src/data/vesselCalls';
import { DEMO_QUESTION, DEMO_STEPS, applyBerthOutage } from '../../src/domain/demoScript';
import { buildInterventionQueue } from '../../src/domain/interventionQueue';
import { calcInventoryImpacts } from '../../src/domain/inventoryImpact';
import { deriveMetrics } from '../../src/domain/metrics';
import { classifyQuestion } from '../../src/domain/router';
import { DEFAULT_SIM } from '../../src/domain/scenario';
import { buildVesselOpsRows } from '../../src/domain/vesselOps';
import type { Scenario } from '../../src/domain/types';

const NOW = new Date('2026-07-06T02:00:00Z');
const demoScenario = BUILT_IN_SCENARIOS.find((s) => s.name === DEMO_SCENARIO_NAME) as Scenario;

function runDemoDerivation() {
  const berths = applyBerthOutage(BERTHS, NOW);
  const calls = getVesselCalls(NOW);
  const derived = deriveMetrics({
    scenario: demoScenario,
    sim: DEFAULT_SIM,
    liveStrait: null,
    telemetry: null,
    disruptions: [],
    calls,
    berths,
  });
  const rows = buildVesselOpsRows(calls, [], derived.metrics.estimatedWaitHours);
  const queue = buildInterventionQueue({
    derived,
    rows,
    scenario: demoScenario,
    skuImpacts: calcInventoryImpacts(rows, INVENTORY_SKUS),
    now: NOW,
  });
  return { derived, queue };
}

describe('demo fixture (plan 13 -- exact, no substitutes)', () => {
  it('pins the built-in demo scenario conditions', () => {
    expect(demoScenario).toBeDefined();
    expect(demoScenario.weatherRisk).toBe('High');
    expect(demoScenario.scenarioWeather?.strait.wind_kmh).toBe(88);
    expect(demoScenario.inventoryDays).toBe(2.5);
    expect(demoScenario.vesselName).toBe('MV Sealink Meridian');
    expect(demoScenario.conflictFlag).toContain('GDACS');
  });

  it('overlays a two-hour outage on B03 only', () => {
    const berths = applyBerthOutage(BERTHS, NOW);
    const b03 = berths.find((b) => b.id === 'B03');
    expect(b03?.available).toBe(false);
    expect(b03?.unavailableUntil).toBe(new Date(NOW.getTime() + 2 * 3_600_000).toISOString());
    expect(berths.filter((b) => !b.available)).toHaveLength(1);
    expect(BERTHS.find((b) => b.id === 'B03')?.available).toBe(true);
  });

  it('produces the demo conflict, cold-chain alert, and High risk', () => {
    const { derived, queue } = runDemoDerivation();
    expect(derived.metrics.riskLevel).toBe('High');
    expect(derived.conflictFlags.some((f) => f.includes('MV Sealink Meridian') && f.includes('B03'))).toBe(true);
    const ids = queue.map((q) => q.alert.id);
    expect(ids).toContain('ALERT-COLDCHAIN-C-001');
    expect(ids).toContain('ALERT-CONFLICT-B03-unavailable_berth');
    expect(ids).toContain('ALERT-RISK');
    expect(ids).toContain('ALERT-WEATHER');
  });

  it('is deterministic: two runs produce identical risk and cost outputs', () => {
    const a = runDemoDerivation();
    const b = runDemoDerivation();
    expect(b.derived.metrics).toEqual(a.derived.metrics);
    expect(b.queue.map((q) => ({ id: q.alert.id, cost: q.recommended?.costSGD, action: q.recommended?.action }))).toEqual(
      a.queue.map((q) => ({ id: q.alert.id, cost: q.recommended?.costSGD, action: q.recommended?.action })),
    );
  });

  it('routes the demo question to the full pipeline', () => {
    expect(classifyQuestion(DEMO_QUESTION)?.route).toBe('full');
  });

  it('walks the plan-13 order and pauses for the planner', () => {
    expect(DEMO_STEPS.map((s) => s.id)).toEqual([
      'conditions',
      'vessels',
      'impact',
      'integrity',
      'advisor',
      'decision',
      'complete',
    ]);
    expect(DEMO_STEPS.find((s) => s.action === 'ask_advisor')?.view).toBe('ai-advisor');
    expect(DEMO_STEPS.find((s) => s.action === 'await_planner')?.view).toBe('interventions');
  });
});
