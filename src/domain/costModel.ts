import type { CostLine, OptionEstimate, OptionEstimates, RerouteCost, WeatherRisk } from './types';

// Deterministic cost-service model: assumption-based estimates, not live rates.
// All figures are planning assumptions for the Sealink Asia case; tune here,
// not in components.
export const COST_ASSUMPTIONS = {
  HOLDING_PER_DAY_SGD: 8_000,
  SLA_PENALTY_PER_DAY_SGD: 25_000,
  EXPEDITE_PREMIUM_SGD: 60_000,
  REROUTE_BASE_SGD: { Low: 40_000, Medium: 90_000, High: 150_000 } satisfies Record<RerouteCost, number>,
  ALT_PORT_TRANSIT_DAYS: { 'Port Klang': 1.5, 'Pasir Panjang Terminal': 0.5, 'N/A': 2.0 },
  WEATHER_DELAY_DAYS: { Low: 0, Medium: 0.5, High: 1.0, Unknown: 0.5 } satisfies Record<WeatherRisk, number>,
  UNLOAD_DAYS: 0.5,
  REPLENISH_DAYS: 7,
} as const;

const A = COST_ASSUMPTIONS;

function altPortTransitDays(port: string): number {
  const table: Record<string, number | undefined> = A.ALT_PORT_TRANSIT_DAYS;
  return table[port] ?? A.ALT_PORT_TRANSIT_DAYS['N/A'];
}

function buildOption({
  arrivalDay,
  inventoryDays,
  extra = [],
}: {
  arrivalDay: number;
  inventoryDays: number;
  extra?: CostLine[];
}): OptionEstimate {
  const stockoutDays = Math.max(0, arrivalDay - inventoryDays);
  const breakdown: CostLine[] = [
    { label: 'Holding + demurrage', sgd: Math.round(A.HOLDING_PER_DAY_SGD * arrivalDay) },
    ...(stockoutDays > 0
      ? [{ label: 'SLA penalty exposure', sgd: Math.round(A.SLA_PENALTY_PER_DAY_SGD * stockoutDays) }]
      : []),
    ...extra,
  ];
  return {
    arrivalDay: Math.round(arrivalDay * 10) / 10,
    stockoutDays: Math.round(stockoutDays * 10) / 10,
    viable: stockoutDays === 0,
    totalCost: breakdown.reduce((sum, b) => sum + b.sgd, 0),
    breakdown,
  };
}

export interface CostModelInputs {
  effectiveBerthWait: number;
  effectiveWeatherRisk: WeatherRisk;
  inventoryDays: number;
  rerouteCost: RerouteCost;
  alternatePort: string;
}

export function estimateOptions({
  effectiveBerthWait,
  effectiveWeatherRisk,
  inventoryDays,
  rerouteCost,
  alternatePort,
}: CostModelInputs): OptionEstimates {
  const weatherDelay = A.WEATHER_DELAY_DAYS[effectiveWeatherRisk];

  const wait = buildOption({
    arrivalDay: effectiveBerthWait / 24 + weatherDelay + A.UNLOAD_DAYS,
    inventoryDays,
  });

  const reroute = buildOption({
    arrivalDay: altPortTransitDays(alternatePort) + A.UNLOAD_DAYS,
    inventoryDays,
    extra: [{ label: 'Reroute (feeder + trucking)', sgd: A.REROUTE_BASE_SGD[rerouteCost] }],
  });

  const expedite = buildOption({
    arrivalDay: 1.0,
    inventoryDays,
    extra: [{ label: 'Expedite premium', sgd: A.EXPEDITE_PREMIUM_SGD }],
  });

  return { wait, reroute, expedite };
}

export function formatSGD(sgd: number): string {
  return `S$${Math.round(sgd / 1000)}k`;
}
