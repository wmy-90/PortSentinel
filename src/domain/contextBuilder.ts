import { formatSGD } from './costModel';
import type { DerivedMetrics } from './metrics';
import type { OptimizerResult } from './optimizer';
import type { SkuImpact } from './inventoryImpact';
import type { OptionEstimates, Scenario, Sim, WeatherPoint } from './types';

// Deterministic operational context for every AI call. Real figures from the
// domain models are injected so agents never invent numbers, every simulated
// value is labelled, and the governance rules ride along in the prompt.

export interface WeatherContext {
  strait: (WeatherPoint & { swell_m: number }) | null;
  sgStrait: (WeatherPoint & { swell_m: number }) | null;
  sg: { wind_kmh: number; precipitation: number } | null;
  stale: boolean;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface ChatContextInputs {
  derived: DerivedMetrics;
  scenario: Scenario;
  sim: Sim;
  weather: WeatherContext | null;
  vesselCount: number;
  optionEstimates: OptionEstimates;
  optimizer: OptimizerResult;
  skuImpacts: SkuImpact[];
  chatHistory: ChatTurn[];
  retrievedCount: number;
  retrievalWeak: boolean;
}

function optionsBlock(options: OptionEstimates, optimizer: OptimizerResult, scenario: Scenario): string {
  const line = (name: string, o: OptionEstimates['wait']) =>
    `${name}: arrival day ${o.arrivalDay}, est. cost ${formatSGD(o.totalCost)}, ` +
    (o.viable ? 'stockout risk: NONE' : `STOCKOUT exposure ${o.stockoutDays}d (SLA penalty included in cost)`);
  return `[QUANTIFIED OPTION ANALYSIS -- deterministic cost model]
${line('WAIT', options.wait)}
${line(`REROUTE via ${scenario.alternatePort}`, options.reroute)}
${line('EXPEDITE', options.expedite)}
Optimizer: cheapest viable option is ${optimizer.best ?? 'NONE (no option avoids a stockout)'}; reroute overtakes waiting at ${
    optimizer.crossovers.rerouteOvertakesWaitAtHours ?? '>96'
  }h berth wait, expedite at ${optimizer.crossovers.expediteOvertakesWaitAtHours ?? '>96'}h.
These are assumption-based planning estimates from the deterministic cost model, not live rates. Use these exact figures -- do not invent other numbers.`;
}

function inventoryBlock(impacts: SkuImpact[]): string {
  if (impacts.length === 0) return '[INVENTORY AND SAFETY STOCK -- deterministic model]\nNo SKUs linked to delayed vessel calls.';
  const lines = impacts.slice(0, 6).map(({ sku, impact, vesselName, predictedDelayDays }) => {
    const stockout =
      impact.expectedStockoutInDays !== null
        ? `stockout in ~${impact.expectedStockoutInDays}d; recommend +${impact.additionalCoverageDays}d cover (${impact.recommendedSafetyStockUnits} units)`
        : 'no stockout projected';
    return `${sku.sku} (${vesselName}, delay ${predictedDelayDays}d): ${impact.daysOfCoverRemaining}d cover remaining; ${stockout}`;
  });
  return `[INVENTORY AND SAFETY STOCK -- deterministic model, SIMULATED dataset]
${lines.join('\n')}
These safety-stock figures come from the deterministic model; explain them but never alter or invent inventory values.`;
}

function memoryBlock(history: ChatTurn[]): string {
  const turns = history.slice(-6);
  if (turns.length === 0) return '[CONVERSATION SO FAR]\nNone -- this is the first question of the session.';
  const lines = turns.map((turn) => {
    const who = turn.role === 'user' ? 'Planner' : 'PortSentinel';
    const text = turn.text.replace(/\s+/g, ' ').trim();
    return `${who}: ${text.length > 300 ? `${text.slice(0, 300)}...` : text}`;
  });
  return `[CONVERSATION SO FAR]\n${lines.join('\n')}`;
}

export function buildContext(i: ChatContextInputs): string {
  const m = i.derived.metrics;
  const o = m.berthOccupancyPct;
  const now = new Date().toLocaleTimeString('en-SG', { hour: '2-digit', minute: '2-digit', hour12: false });

  const terminalBlock = `Berth occupancy [SIMULATED telemetry/scenario]: T1 ${o.T1}% | T2 ${o.T2}% | T3 ${o.T3}% | T4 ${o.T4}% | T5 ${o.T5}% (avg ${m.avgBerthOccupancyPct}%)
Vessels waiting at anchorage [SIMULATED]: ${m.waitingCount}${
    i.scenario.defaultWaitingVesselNames.length > 0 ? ` (${i.scenario.defaultWaitingVesselNames.join(', ')})` : ''
  }
Vessel telemetry [SIMULATED fleet]: ${i.vesselCount} vessels tracked around Tuas`;

  const weatherBlock = i.weather && !i.weather.stale && i.weather.strait
    ? `Malacca Strait: wind ${i.weather.strait.wind_kmh} km/h, wave ${i.weather.strait.wave_m}m, swell ${i.weather.strait.swell_m}m
Singapore Strait: wind ${i.weather.sgStrait?.wind_kmh ?? 'N/A'} km/h, wave ${i.weather.sgStrait?.wave_m ?? 'N/A'}m
Singapore: wind ${i.weather.sg?.wind_kmh ?? 'N/A'} km/h, precipitation ${i.weather.sg?.precipitation ?? 'N/A'}mm`
    : i.weather?.stale
      ? 'STALE DATA -- weather API unreachable; treat weather-derived values as unverified.'
      : 'Weather data unavailable -- API unreachable; treat weather-derived values as unverified.';

  const overrides: string[] = [];
  if (i.sim.berthWaitHours !== null) overrides.push(`Berth wait overridden to ${i.sim.berthWaitHours}h`);
  if (i.sim.inventoryDays !== null) overrides.push(`Inventory coverage overridden to ${i.sim.inventoryDays} days`);
  if (i.sim.cargoUrgency !== null) overrides.push(`Cargo urgency overridden to ${i.sim.cargoUrgency}`);
  if (i.sim.weatherRisk !== null) overrides.push(`Weather risk overridden to ${i.sim.weatherRisk}`);
  const overrideBlock = overrides.length > 0
    ? `[WHAT-IF SIMULATION ACTIVE]\n${overrides.join('\n')}\nTreat overridden values as hypothetical scenario inputs.`
    : '[NO SIMULATION OVERRIDES -- values reflect scenario or simulated data as labelled]';

  const conflictBlock = i.derived.conflictFlags.length > 0
    ? `Known data conflicts:\n${i.derived.conflictFlags.map((f) => `- ${f}`).join('\n')}`
    : 'No known data conflicts in the current state.';

  const kbBlock = i.retrievalWeak
    ? '[KNOWLEDGE BASE SUPPORT]\nWEAK -- no strongly relevant playbook, SOP, or reference matched this question. Treat domain-specific claims with caution, lower CONFIDENCE, and say so explicitly.'
    : `[KNOWLEDGE BASE SUPPORT]\n${i.retrievedCount} relevant reference document(s) retrieved and supplied; cite them by [ID] where they support a claim.`;

  return `[OPERATIONAL STATE -- ${now} SGT]
${terminalBlock}

[WEATHER -- deterministic simulation]
${weatherBlock}

[EFFECTIVE OPERATING VALUES]
Berth wait (effective): ${i.derived.effectiveInputs.berthWait}h
Weather risk (effective): ${i.derived.effectiveInputs.weatherRisk}
Inventory coverage: ${i.derived.effectiveInputs.inventoryDays} days [SIMULATED -- no live source]
Cargo urgency: ${i.derived.effectiveInputs.cargoUrgency} [SCENARIO INPUT]
Composite risk (deterministic): ${m.riskTotal}/100 -- ${m.riskLevel}
Resilience (deterministic): ${m.resilience}/100
Active disruptions (simulated fixture, red + orange): ${m.activeDisruptions}
${conflictBlock}

${optionsBlock(i.optionEstimates, i.optimizer, i.scenario)}

${inventoryBlock(i.skuImpacts)}

[SCENARIO CONTEXT]
Active incident: ${i.scenario.name}
Cargo type: ${i.scenario.cargoType}
Vessel of concern: ${i.scenario.vesselName} (origin: ${i.scenario.origin})
Alternate port: ${i.scenario.alternatePort}

${overrideBlock}

[DECISION GOVERNANCE -- non-negotiable]
Every recommendation is advisory only and enters the lifecycle at PROPOSED. A human planner approves, rejects, or escalates in the Interventions view. Never state or imply that any operational action has been executed, scheduled, or approved.

${kbBlock}

${memoryBlock(i.chatHistory)}`.trim();
}
