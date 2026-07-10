import type { Scenario } from '../domain/types';

// Built-in scenario content carried from v1 (../PortSentinel/src/data/scenarios.js,
// plan section 10). Scenario baselines are authored operational fixtures, so any
// value they drive renders with a <SourceTag variant="simulated"> label; the
// "Baseline Operations" scenario defers to the deterministic simulation with
// no scenario overlay (its liveMode flag historically meant "live feeds" and
// now means "baseline mode").

export const BASELINE_SCENARIO_NAME = 'Baseline Operations';
// The scripted P7 demonstration pins to this built-in scenario (plan 13);
// custom scenarios can never shadow it (builder reserves built-in names).
export const DEMO_SCENARIO_NAME = 'Malacca Storm -- Berth 03 Outage (Demo)';

export const BUILT_IN_SCENARIOS: Scenario[] = [
  {
    name: BASELINE_SCENARIO_NAME,
    liveMode: true,
    berthWait: 0,
    inventoryDays: 7,
    cargoUrgency: 'Normal',
    rerouteCost: 'Low',
    cargoType: 'Deterministic simulated operations -- no scenario overlay',
    vesselName: 'N/A',
    origin: 'N/A',
    alternatePort: 'N/A',
    defaultBerthOccupancy: { T1: 0, T2: 0, T3: 0, T4: 0, T5: 0 },
    defaultWaitingCount: 0,
    defaultWaitingVesselNames: [],
    conflictFlag: null,
  },
  {
    name: 'Typhoon Yagi',
    berthWait: 28,
    inventoryDays: 2.3,
    cargoUrgency: 'Critical',
    rerouteCost: 'Medium',
    weatherRisk: 'High',
    scenarioWeather: {
      strait: { wind_kmh: 95, wave_m: 4.5 },
      sgStrait: { wind_kmh: 88, wave_m: 3.8 },
    },
    cargoType: 'Critical electronics components',
    vesselName: 'MV Sealink Proteus',
    origin: 'Rotterdam',
    alternatePort: 'Port Klang',
    defaultBerthOccupancy: { T1: 74, T2: 81, T3: 100, T4: 87, T5: 52 },
    defaultWaitingCount: 7,
    defaultWaitingVesselNames: ['MV Pacific Trader', 'MV Asian Horizon', 'MV Nordic Star', 'MV Sea Eagle', 'MV Baltic Wind'],
    conflictFlag: 'Weather forecast differs between MPA advisory and vessel AIS feed',
  },
  {
    // Plan 13 initial conditions: severe Malacca Strait weather, crane
    // productivity predicted to fall, Berth 03 out for two hours (overlaid by
    // the demo engine), three affected vessels with medical + reefer cargo on
    // MV Sealink Meridian, and limited downstream inventory coverage.
    name: DEMO_SCENARIO_NAME,
    berthWait: 18,
    inventoryDays: 2.5,
    cargoUrgency: 'Critical',
    rerouteCost: 'Medium',
    weatherRisk: 'High',
    scenarioWeather: {
      strait: { wind_kmh: 88, wave_m: 4.2 },
      sgStrait: { wind_kmh: 76, wave_m: 3.2 },
    },
    cargoType: 'Medical supplies and reefer produce',
    vesselName: 'MV Sealink Meridian',
    origin: 'Rotterdam',
    alternatePort: 'Pasir Panjang Terminal',
    defaultBerthOccupancy: { T1: 76, T2: 82, T3: 88, T4: 79, T5: 54 },
    defaultWaitingCount: 5,
    defaultWaitingVesselNames: ['MV Pacific Trader', 'MV Asian Horizon', 'MV Sea Eagle'],
    conflictFlag: 'Storm track differs between the GDACS advisory and Malacca Strait wind observations',
  },
  {
    name: 'Terminal 3 Fire',
    berthWait: 18,
    inventoryDays: 4.1,
    cargoUrgency: 'High',
    rerouteCost: 'Low',
    weatherRisk: 'Low',
    scenarioWeather: {
      strait: { wind_kmh: 18, wave_m: 0.8 },
      sgStrait: { wind_kmh: 14, wave_m: 0.5 },
    },
    cargoType: 'Consumer electronics',
    vesselName: 'MV Horizon Star',
    origin: 'Shenzhen',
    alternatePort: 'Pasir Panjang Terminal',
    defaultBerthOccupancy: { T1: 68, T2: 72, T3: 97, T4: 74, T5: 49 },
    defaultWaitingCount: 4,
    defaultWaitingVesselNames: ['MV Baltic Wind', 'MV Sea Lion', 'MV Eastern Promise'],
    conflictFlag: null,
  },
  {
    name: 'Rotterdam Supplier Delay',
    berthWait: 6,
    inventoryDays: 6.5,
    cargoUrgency: 'Normal',
    rerouteCost: 'Low',
    weatherRisk: 'Low',
    scenarioWeather: {
      strait: { wind_kmh: 22, wave_m: 1.0 },
      sgStrait: { wind_kmh: 18, wave_m: 0.7 },
    },
    cargoType: 'Industrial machinery parts',
    vesselName: 'MV Baltic Trader',
    origin: 'Rotterdam',
    alternatePort: 'N/A',
    defaultBerthOccupancy: { T1: 58, T2: 64, T3: 61, T4: 70, T5: 44 },
    defaultWaitingCount: 2,
    defaultWaitingVesselNames: ['MV Eastern Promise'],
    conflictFlag: null,
  },
];
