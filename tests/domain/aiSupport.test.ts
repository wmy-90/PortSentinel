import { describe, expect, it } from 'vitest';
import { BUILT_IN_SCENARIOS } from '../../src/data/scenarios';
import { INVENTORY_SKUS } from '../../src/data/cargoInventory';
import { getVesselCalls } from '../../src/data/vesselCalls';
import { buildContext } from '../../src/domain/contextBuilder';
import { extractCitedIds, stripInvalidCitations } from '../../src/domain/citations';
import { estimateOptions } from '../../src/domain/costModel';
import { calcInventoryImpacts } from '../../src/domain/inventoryImpact';
import { answerLocally } from '../../src/domain/localAnswers';
import { deriveMetrics } from '../../src/domain/metrics';
import { optimize } from '../../src/domain/optimizer';
import { parseAgentSections, parsedConfidenceLevel } from '../../src/domain/responseParser';
import { DEFAULT_SIM } from '../../src/domain/scenario';
import { detectDisagreement, detectStance } from '../../src/domain/stance';
import { buildVesselOpsRows } from '../../src/domain/vesselOps';
import type { Scenario } from '../../src/domain/types';

const NOW = new Date('2026-07-05T04:00:00Z');
const typhoon = BUILT_IN_SCENARIOS.find((s) => s.name === 'Typhoon Yagi') as Scenario;

const derived = deriveMetrics({
  scenario: typhoon,
  sim: DEFAULT_SIM,
  liveStrait: null,
  telemetry: null,
  disruptions: [],
  calls: [],
  berths: [],
});

describe('responseParser', () => {
  const sample = `[SITUATION] Berth 03 outage. [OPERATIONAL IMPACT] Three vessels affected.
[RECOMMENDED INTERVENTION] Reassign to PPT. [ALTERNATIVE OPTIONS] Wait; expedite.
[TRADE-OFFS] Cost vs delay. [INVENTORY IMPACT] Insulin at risk.
[CONFIDENCE] Medium -- weather source stale. [EVIDENCE] [REROUTE-PB-05] applies.
[DATA LIMITATIONS] MPA feed unavailable.`;

  it('parses all nine sections and pins approvalStatus to proposed', () => {
    const sections = parseAgentSections(sample);
    expect(sections.situation).toBe('Berth 03 outage.');
    expect(sections.recommendedIntervention).toBe('Reassign to PPT.');
    expect(sections.inventoryImpact).toBe('Insulin at risk.');
    expect(sections.dataLimitations).toBe('MPA feed unavailable.');
    expect(sections.approvalStatus).toBe('proposed');
    expect(parsedConfidenceLevel(sections)).toBe('Medium');
  });

  it('is null-safe on missing sections and empty text', () => {
    const sections = parseAgentSections('free-form answer with no headers');
    expect(sections.situation).toBe('');
    expect(sections.approvalStatus).toBe('proposed');
    expect(parsedConfidenceLevel(sections)).toBeNull();
  });
});

describe('stance and disagreement', () => {
  it('prefers the explicit STANCE line', () => {
    expect(detectStance('Costs are high. STANCE: REROUTE')).toBe('reroute');
    expect(detectStance('STANCE: NONE')).toBeNull();
  });

  it('falls back to keyword margin', () => {
    expect(detectStance('Hold position and monitor; waiting is viable; no immediate action.')).toBe('wait');
    expect(detectStance('Considering rerouting would cost more.')).toBeNull();
  });

  it('describes divergence between specialists', () => {
    const disagreement = detectDisagreement({
      portOps: 'STANCE: WAIT',
      maritime: 'STANCE: REROUTE',
      inventory: 'STANCE: REROUTE',
      costService: 'STANCE: NONE',
    });
    expect(disagreement).toContain('Specialists diverge');
    expect(disagreement).toContain('Maritime Risk');
    expect(detectDisagreement({ portOps: 'STANCE: WAIT', maritime: 'STANCE: WAIT' })).toBeNull();
  });
});

describe('citations hygiene', () => {
  it('strips ids that were never supplied and keeps valid ones', () => {
    const valid = new Set(['REROUTE-PB-05']);
    const text = 'Shift in-port [REROUTE-PB-05] per playbook [FAKE-DOC-99]. [SITUATION] header stays.';
    const cleaned = stripInvalidCitations(text, valid);
    expect(cleaned).toContain('[REROUTE-PB-05]');
    expect(cleaned).not.toContain('FAKE-DOC-99');
    expect(cleaned).toContain('[SITUATION]');
    expect(extractCitedIds(cleaned, valid)).toEqual(['REROUTE-PB-05']);
  });
});

describe('localAnswers', () => {
  const inputs = {
    derived,
    scenarioName: 'Typhoon Yagi',
    liveMode: false,
    waitingVesselNames: typhoon.defaultWaitingVesselNames,
    vesselCount: 3,
    yardUtilisationPct: 63,
    craneProductivityMovesPerHour: 29.5,
    trackedDisruptions: 36,
  };

  it('answers metric lookups with values and provenance', () => {
    expect(answerLocally('what is the berth wait?', inputs)).toContain('28h');
    expect(answerLocally('current risk score', inputs)).toContain('81/100');
    expect(answerLocally('show berth occupancy', inputs)).toContain('simulated');
    expect(answerLocally('is the ais feed online?', inputs)).toContain('3 simulated vessels');
  });

  it('falls back to a snapshot for unrecognised lookups', () => {
    expect(answerLocally('status please', inputs)).toContain('Current snapshot');
  });
});

describe('inventoryImpact', () => {
  it('computes deterministic impacts for SKUs linked to delayed calls', () => {
    const rows = buildVesselOpsRows(getVesselCalls(NOW), [], 28);
    const impacts = calcInventoryImpacts(rows, INVENTORY_SKUS);
    expect(impacts.length).toBeGreaterThanOrEqual(6);
    const insulin = impacts.find((i) => i.sku.sku === 'MED-INSULIN-40');
    expect(insulin).toBeDefined();
    expect(insulin?.vesselName).toBe('MV Sealink Meridian');
    // 460/200 + 0.5 = 2.8d cover vs ~1.2d delay -> no stockout at this delay,
    // but the sort puts the tightest coverage first deterministically.
    expect(impacts[0]?.impact.daysOfCoverRemaining).toBeLessThanOrEqual(impacts[impacts.length - 1]?.impact.daysOfCoverRemaining ?? 99);
  });
});

describe('contextBuilder', () => {
  it('injects deterministic figures, labels, and governance rules', () => {
    const rows = buildVesselOpsRows(getVesselCalls(NOW), [], 28);
    const optionEstimates = estimateOptions({
      effectiveBerthWait: 28,
      effectiveWeatherRisk: 'High',
      inventoryDays: 2.3,
      rerouteCost: 'Medium',
      alternatePort: 'Port Klang',
    });
    const context = buildContext({
      derived,
      scenario: typhoon,
      sim: DEFAULT_SIM,
      weather: null,
      vesselCount: 0,
      optionEstimates,
      optimizer: optimize({
        effectiveBerthWait: 28,
        effectiveWeatherRisk: 'High',
        inventoryDays: 2.3,
        rerouteCost: 'Medium',
        alternatePort: 'Port Klang',
      }),
      skuImpacts: calcInventoryImpacts(rows, INVENTORY_SKUS),
      chatHistory: [{ role: 'user', text: 'earlier question' }],
      retrievedCount: 4,
      retrievalWeak: false,
    });

    expect(context).toContain('Composite risk (deterministic): 81/100 -- High');
    expect(context).toContain('[SIMULATED');
    expect(context).toContain('QUANTIFIED OPTION ANALYSIS');
    expect(context).toContain('MED-INSULIN-40');
    expect(context).toContain('DECISION GOVERNANCE');
    expect(context).toContain('Never state or imply');
    expect(context).toContain('Weather data unavailable');
    expect(context).toContain('Planner: earlier question');
  });
});
