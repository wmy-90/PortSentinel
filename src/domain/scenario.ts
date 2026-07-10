import { mapWeatherRisk } from './weatherMapper';
import type { RiskInputs } from './riskScore';
import type { Disruption, Scenario, Sim, WeatherPoint } from './types';

export const DEFAULT_SIM: Sim = {
  berthWaitHours: null,
  inventoryDays: null,
  cargoUrgency: null,
  weatherRisk: null,
};

export function isSimActive(sim: Sim): boolean {
  return (
    sim.berthWaitHours !== null ||
    sim.inventoryDays !== null ||
    sim.cargoUrgency !== null ||
    sim.weatherRisk !== null
  );
}

// Effective risk inputs: scenario baseline overlaid by slider overrides.
// Weather precedence: sim override > scenario label > scenario weather points
// > live strait weather > Unknown (feed down and nothing scripted).
export function resolveRiskInputs(scenario: Scenario, sim: Sim, liveStrait: WeatherPoint | null): RiskInputs {
  const scenarioWeather = scenario.weatherRisk
    ?? (scenario.scenarioWeather ? mapWeatherRisk(scenario.scenarioWeather.strait.wind_kmh, scenario.scenarioWeather.strait.wave_m) : null);
  const liveWeather = liveStrait ? mapWeatherRisk(liveStrait.wind_kmh, liveStrait.wave_m) : null;

  return {
    berthWait: sim.berthWaitHours ?? scenario.berthWait,
    inventoryDays: sim.inventoryDays ?? scenario.inventoryDays,
    cargoUrgency: sim.cargoUrgency ?? scenario.cargoUrgency,
    weatherRisk: sim.weatherRisk ?? scenarioWeather ?? liveWeather ?? 'Unknown',
  };
}

// ---------------------------------------------------------------------------
// Custom scenarios (localStorage codec, same defensive pattern as history.ts)
// ---------------------------------------------------------------------------

export const CUSTOM_SCENARIOS_KEY = 'portsentinel.scenarios.custom.v1';

export function parseCustomScenarios(raw: string | null): Scenario[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Scenario =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Scenario).name === 'string' &&
        typeof (item as Scenario).berthWait === 'number' &&
        typeof (item as Scenario).inventoryDays === 'number',
    );
  } catch {
    return [];
  }
}

export function upsertCustomScenario(list: Scenario[], scenario: Scenario): Scenario[] {
  const custom: Scenario = { ...scenario, custom: true };
  const index = list.findIndex((s) => s.name === custom.name);
  if (index === -1) return [...list, custom];
  return list.map((s, i) => (i === index ? custom : s));
}

export function removeCustomScenario(list: Scenario[], name: string): Scenario[] {
  return list.filter((s) => s.name !== name);
}

// ---------------------------------------------------------------------------
// Load a live disruption event as a scenario
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Scenario builder drafts (plan 5.4)
// ---------------------------------------------------------------------------

export interface ScenarioDraft {
  name: string;
  berthWait: number;
  inventoryDays: number;
  cargoUrgency: Scenario['cargoUrgency'];
  weatherRisk: Exclude<Scenario['weatherRisk'], undefined>;
  cargoType: string;
  alternatePort: string;
}

export const DRAFT_LIMITS = { BERTH_WAIT_MAX: 72, INVENTORY_DAYS_MAX: 14 } as const;

export function validateScenarioDraft(draft: ScenarioDraft, reservedNames: string[]): string | null {
  const name = draft.name.trim();
  if (name.length === 0) return 'Scenario name is required.';
  if (reservedNames.includes(name)) return `"${name}" is a built-in scenario name; choose another.`;
  if (!Number.isFinite(draft.berthWait) || draft.berthWait < 0 || draft.berthWait > DRAFT_LIMITS.BERTH_WAIT_MAX) {
    return `Berth wait must be between 0 and ${DRAFT_LIMITS.BERTH_WAIT_MAX} hours.`;
  }
  if (!Number.isFinite(draft.inventoryDays) || draft.inventoryDays < 0 || draft.inventoryDays > DRAFT_LIMITS.INVENTORY_DAYS_MAX) {
    return `Inventory days must be between 0 and ${DRAFT_LIMITS.INVENTORY_DAYS_MAX}.`;
  }
  return null;
}

export function draftToScenario(draft: ScenarioDraft): Scenario {
  return {
    name: draft.name.trim(),
    custom: true,
    berthWait: draft.berthWait,
    inventoryDays: draft.inventoryDays,
    cargoUrgency: draft.cargoUrgency,
    // Long waits usually mean regional congestion, which raises feeder rates.
    rerouteCost: draft.berthWait >= 24 ? 'Medium' : 'Low',
    weatherRisk: draft.weatherRisk,
    cargoType: draft.cargoType.trim() || 'Mixed containerised cargo',
    vesselName: 'N/A',
    origin: 'N/A',
    alternatePort: draft.alternatePort.trim() || 'N/A',
    defaultBerthOccupancy: { T1: 72, T2: 78, T3: 84, T4: 76, T5: 50 },
    defaultWaitingCount: draft.berthWait >= 24 ? 7 : draft.berthWait >= 12 ? 4 : 2,
    defaultWaitingVesselNames: [],
    conflictFlag: null,
  };
}

const WEATHER_CATEGORY = /cyclone|storm|flood/i;

// Deterministic severity presets; a live event seeds a starting point the
// planner can then adjust with the sliders.
const SEVERITY_PRESETS = {
  red: { berthWait: 30, inventoryDays: 2.5, cargoUrgency: 'Critical', rerouteCost: 'Medium', waiting: 8 },
  orange: { berthWait: 18, inventoryDays: 4, cargoUrgency: 'High', rerouteCost: 'Medium', waiting: 5 },
  mild: { berthWait: 8, inventoryDays: 6, cargoUrgency: 'Normal', rerouteCost: 'Low', waiting: 2 },
} as const;

export function scenarioFromDisruption(disruption: Disruption): Scenario {
  const preset =
    disruption.severity === 'red' ? SEVERITY_PRESETS.red
    : disruption.severity === 'orange' ? SEVERITY_PRESETS.orange
    : SEVERITY_PRESETS.mild;
  const weatherDriven = WEATHER_CATEGORY.test(disruption.category);

  return {
    name: `${disruption.title} (${disruption.source})`,
    custom: true,
    berthWait: preset.berthWait,
    inventoryDays: preset.inventoryDays,
    cargoUrgency: preset.cargoUrgency,
    rerouteCost: preset.rerouteCost,
    weatherRisk: weatherDriven ? (disruption.severity === 'red' ? 'High' : disruption.severity === 'orange' ? 'Medium' : 'Low') : 'Low',
    cargoType: 'Mixed containerised cargo',
    vesselName: 'N/A',
    origin: 'N/A',
    alternatePort: 'Port Klang',
    defaultBerthOccupancy: { T1: 72, T2: 78, T3: 84, T4: 76, T5: 50 },
    defaultWaitingCount: preset.waiting,
    defaultWaitingVesselNames: [],
    conflictFlag: null,
  };
}
