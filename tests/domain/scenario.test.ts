import { describe, expect, it } from 'vitest';
import { BUILT_IN_SCENARIOS, BASELINE_SCENARIO_NAME } from '../../src/data/scenarios';
import { calcRiskScore } from '../../src/domain/riskScore';
import {
  DEFAULT_SIM,
  draftToScenario,
  isSimActive,
  parseCustomScenarios,
  removeCustomScenario,
  resolveRiskInputs,
  scenarioFromDisruption,
  upsertCustomScenario,
  validateScenarioDraft,
} from '../../src/domain/scenario';
import type { Disruption, Scenario } from '../../src/domain/types';

const typhoon = BUILT_IN_SCENARIOS.find((s) => s.name === 'Typhoon Yagi') as Scenario;
const live = BUILT_IN_SCENARIOS.find((s) => s.name === BASELINE_SCENARIO_NAME) as Scenario;

describe('resolveRiskInputs', () => {
  it('uses the scenario baseline when no overrides are set', () => {
    expect(resolveRiskInputs(typhoon, DEFAULT_SIM, null)).toEqual({
      berthWait: 28,
      inventoryDays: 2.3,
      cargoUrgency: 'Critical',
      weatherRisk: 'High',
    });
  });

  it('produces the pinned 81/High gate case from the Typhoon Yagi baseline', () => {
    const risk = calcRiskScore(resolveRiskInputs(typhoon, DEFAULT_SIM, null));
    expect(risk.total).toBe(81);
    expect(risk.level).toBe('High');
  });

  it('lets sim overrides win over every scenario value', () => {
    const inputs = resolveRiskInputs(
      typhoon,
      { berthWaitHours: 4, inventoryDays: 9, cargoUrgency: 'Normal', weatherRisk: 'Low' },
      null,
    );
    expect(inputs).toEqual({ berthWait: 4, inventoryDays: 9, cargoUrgency: 'Normal', weatherRisk: 'Low' });
  });

  it('maps live strait weather when the scenario scripts none', () => {
    expect(resolveRiskInputs(live, DEFAULT_SIM, { wind_kmh: 95, wave_m: 4.5 }).weatherRisk).toBe('High');
    expect(resolveRiskInputs(live, DEFAULT_SIM, { wind_kmh: 10, wave_m: 0.5 }).weatherRisk).toBe('Low');
  });

  it('falls back to Unknown when no weather source exists', () => {
    expect(resolveRiskInputs(live, DEFAULT_SIM, null).weatherRisk).toBe('Unknown');
  });
});

describe('sim state', () => {
  it('detects whether any override is active', () => {
    expect(isSimActive(DEFAULT_SIM)).toBe(false);
    expect(isSimActive({ ...DEFAULT_SIM, berthWaitHours: 12 })).toBe(true);
  });
});

describe('custom scenario codec', () => {
  it('returns an empty list for null, garbage, and non-array payloads', () => {
    expect(parseCustomScenarios(null)).toEqual([]);
    expect(parseCustomScenarios('not json')).toEqual([]);
    expect(parseCustomScenarios('{"a":1}')).toEqual([]);
  });

  it('round-trips scenarios and filters malformed entries', () => {
    const list = upsertCustomScenario([], { ...typhoon, name: 'My Drill' });
    const parsed = parseCustomScenarios(JSON.stringify([...list, { name: 'broken' }]));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.name).toBe('My Drill');
    expect(parsed[0]?.custom).toBe(true);
  });

  it('upserts by name and removes by name', () => {
    let list = upsertCustomScenario([], { ...typhoon, name: 'Drill' });
    list = upsertCustomScenario(list, { ...typhoon, name: 'Drill', berthWait: 40 });
    expect(list).toHaveLength(1);
    expect(list[0]?.berthWait).toBe(40);
    expect(removeCustomScenario(list, 'Drill')).toEqual([]);
  });
});

describe('scenario builder drafts', () => {
  const draft = {
    name: 'Monsoon Drill',
    berthWait: 20,
    inventoryDays: 5,
    cargoUrgency: 'High' as const,
    weatherRisk: 'Medium' as const,
    cargoType: 'Electronics',
    alternatePort: 'Port Klang',
  };
  const reserved = BUILT_IN_SCENARIOS.map((s) => s.name);

  it('accepts a valid draft and rejects empty or reserved names', () => {
    expect(validateScenarioDraft(draft, reserved)).toBeNull();
    expect(validateScenarioDraft({ ...draft, name: '  ' }, reserved)).toMatch(/required/);
    expect(validateScenarioDraft({ ...draft, name: 'Typhoon Yagi' }, reserved)).toMatch(/built-in/);
  });

  it('bounds numeric fields', () => {
    expect(validateScenarioDraft({ ...draft, berthWait: 100 }, reserved)).toMatch(/Berth wait/);
    expect(validateScenarioDraft({ ...draft, inventoryDays: -1 }, reserved)).toMatch(/Inventory days/);
  });

  it('converts a draft into a complete custom scenario', () => {
    const scenario = draftToScenario(draft);
    expect(scenario.custom).toBe(true);
    expect(scenario.name).toBe('Monsoon Drill');
    expect(scenario.rerouteCost).toBe('Low');
    expect(draftToScenario({ ...draft, berthWait: 30 }).rerouteCost).toBe('Medium');
    expect(draftToScenario({ ...draft, cargoType: ' ' }).cargoType).toBe('Mixed containerised cargo');
  });
});

describe('scenarioFromDisruption', () => {
  const cyclone: Disruption = {
    id: 'GDACS-1',
    source: 'GDACS',
    category: 'tropical_cyclone',
    title: 'Typhoon Test',
    severity: 'red',
    lat: 15,
    lon: 130,
    startedAt: null,
  };

  it('maps a red weather event to a critical high-weather scenario', () => {
    const scenario = scenarioFromDisruption(cyclone);
    expect(scenario.custom).toBe(true);
    expect(scenario.name).toBe('Typhoon Test (GDACS)');
    expect(scenario.cargoUrgency).toBe('Critical');
    expect(scenario.weatherRisk).toBe('High');
    expect(scenario.berthWait).toBe(30);
  });

  it('keeps weather risk Low for non-weather categories', () => {
    const quake = scenarioFromDisruption({ ...cyclone, category: 'earthquake', severity: 'green' });
    expect(quake.weatherRisk).toBe('Low');
    expect(quake.cargoUrgency).toBe('Normal');
  });
});
