import { describe, expect, it } from 'vitest';
import { BUILT_IN_SCENARIOS, BASELINE_SCENARIO_NAME } from '../../src/data/scenarios';
import { getTerminalTelemetry } from '../../src/data/terminalOps';
import { getVesselCalls } from '../../src/data/vesselCalls';
import { countActiveDisruptions, deriveMetrics } from '../../src/domain/metrics';
import { DEFAULT_SIM } from '../../src/domain/scenario';
import { estimateWaitHours } from '../../src/domain/vesselClassifier';
import type { MetricsInputs } from '../../src/domain/metrics';
import type { BerthStatus, Disruption, Scenario } from '../../src/domain/types';

const NOW = new Date('2026-07-05T04:00:00Z');

const typhoon = BUILT_IN_SCENARIOS.find((s) => s.name === 'Typhoon Yagi') as Scenario;
const live = BUILT_IN_SCENARIOS.find((s) => s.name === BASELINE_SCENARIO_NAME) as Scenario;

function disruption(severity: Disruption['severity']): Disruption {
  return {
    id: `T-${severity}-${Math.random()}`,
    source: 'GDACS',
    category: 'tropical_cyclone',
    title: 'Test event',
    severity,
    lat: 10,
    lon: 120,
    startedAt: null,
  };
}

function baseInputs(overrides: Partial<MetricsInputs> = {}): MetricsInputs {
  return {
    scenario: typhoon,
    sim: DEFAULT_SIM,
    liveStrait: null,
    telemetry: null,
    disruptions: [],
    calls: [],
    berths: [],
    ...overrides,
  };
}

describe('countActiveDisruptions', () => {
  it('counts only red and orange events as operationally active', () => {
    expect(countActiveDisruptions([disruption('red'), disruption('orange'), disruption('green'), disruption('unknown')])).toBe(2);
  });
});

describe('deriveMetrics', () => {
  it('derives the pinned Typhoon Yagi baseline', () => {
    const { metrics, conflictFlags } = deriveMetrics(baseInputs());
    expect(metrics.riskTotal).toBe(81);
    expect(metrics.riskLevel).toBe('High');
    expect(metrics.avgBerthOccupancyPct).toBe(79);
    expect(metrics.waitingCount).toBe(7);
    expect(metrics.estimatedWaitHours).toBe(28);
    expect(conflictFlags).toContain('Weather forecast differs between MPA advisory and vessel AIS feed');
  });

  it('reacts to slider overrides', () => {
    const baseline = deriveMetrics(baseInputs());
    const relaxed = deriveMetrics(baseInputs({ sim: { ...DEFAULT_SIM, berthWaitHours: 2, cargoUrgency: 'Normal' } }));
    expect(relaxed.metrics.riskTotal).toBeLessThan(baseline.metrics.riskTotal);
    expect(relaxed.metrics.estimatedWaitHours).toBe(2);
  });

  it('reacts to disruptions: resilience falls as active events accumulate', () => {
    const calm = deriveMetrics(baseInputs());
    const stormy = deriveMetrics(baseInputs({ disruptions: [disruption('red'), disruption('orange')] }));
    expect(stormy.metrics.activeDisruptions).toBe(2);
    expect(stormy.metrics.resilience).toBeLessThan(calm.metrics.resilience);
  });

  it('uses telemetry occupancy and queue plus mapped live weather in baseline mode', () => {
    const telemetry = getTerminalTelemetry(NOW);
    const derived = deriveMetrics(
      baseInputs({ scenario: live, telemetry, liveStrait: { wind_kmh: 95, wave_m: 4.5 } }),
    );
    expect(derived.metrics.berthOccupancyPct).toEqual(telemetry.berthOccupancyPct);
    expect(derived.metrics.waitingCount).toBe(telemetry.vesselQueueLength);
    expect(derived.effectiveInputs.weatherRisk).toBe('High');
  });

  it('keeps scenario defaults when telemetry is unavailable in baseline mode', () => {
    const derived = deriveMetrics(baseInputs({ scenario: live }));
    expect(derived.metrics.berthOccupancyPct).toEqual(live.defaultBerthOccupancy);
  });

  it('derives the baseline wait from the telemetry queue, not the risk-input wait', () => {
    const telemetry = getTerminalTelemetry(NOW);
    const derived = deriveMetrics(baseInputs({ scenario: live, telemetry }));
    expect(derived.metrics.estimatedWaitHours).toBe(estimateWaitHours(telemetry.vesselQueueLength));
    // Risk inputs stay scenario/slider-resolved for reproducible risk scores.
    expect(derived.effectiveInputs.berthWait).toBe(live.berthWait);
  });

  it('uses scenario defaults for the queue and wait in scenario mode', () => {
    const scenarioMode = deriveMetrics(baseInputs());
    expect(scenarioMode.metrics.waitingCount).toBe(typhoon.defaultWaitingCount);
    expect(scenarioMode.metrics.estimatedWaitHours).toBe(28); // pinned Typhoon baseline unchanged
  });

  it('computes berth conflict flags from the B03 outage fixture', () => {
    const calls = getVesselCalls(NOW);
    const outage: BerthStatus = {
      id: 'B03',
      terminal: 'T1',
      occupied: false,
      assignedVessel: null,
      available: false,
      unavailableUntil: new Date(NOW.getTime() + 2 * 3_600_000).toISOString(),
      delayHours: 2,
      craneCount: 3,
      craneCapacityMovesPerHour: 30,
    };
    const derived = deriveMetrics(baseInputs({ calls, berths: [outage] }));
    expect(derived.berthConflicts).toHaveLength(1);
    expect(derived.berthConflicts[0]?.kind).toBe('unavailable_berth');
    expect(derived.berthConflicts[0]?.vessels).toEqual(['MV Sealink Meridian']);
    expect(derived.conflictFlags.some((f) => f.includes('MV Sealink Meridian'))).toBe(true);
  });
});
