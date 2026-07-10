import type { CargoUrgency, SafetyStockImpact, ServiceLevel } from './types';

// Deterministic safety-stock impact model. The AI may explain these numbers
// but never generates them.
//
// Simplifying assumptions (also returned per result so the UI can show them):
// - Demand burns at a constant avgDailyDemandUnits with no variability input;
//   the service-level factor scales the buffer instead of a demand-sigma term.
// - The predicted delay is treated as deterministic.
// - Replenishment lands as one shipment of incomingCargoUnits.
export const SERVICE_LEVEL_FACTORS: Record<ServiceLevel, number> = {
  0.9: 1.28,
  0.95: 1.65,
  0.99: 2.33,
};

export const PRIORITY_BUFFER_DAYS: Record<CargoUrgency, number> = {
  Normal: 0,
  High: 0.5,
  Critical: 1,
};

export interface SafetyStockInputs {
  sku: string;
  predictedDelayDays: number;
  currentInventoryUnits: number;
  avgDailyDemandUnits: number;
  incomingCargoUnits: number;
  cargoPriority: CargoUrgency;
  existingSafetyStockDays: number;
  serviceLevel: ServiceLevel;
}

export function calcSafetyStockAdjustment(inputs: SafetyStockInputs): SafetyStockImpact {
  const {
    sku,
    predictedDelayDays,
    currentInventoryUnits,
    avgDailyDemandUnits,
    incomingCargoUnits,
    cargoPriority,
    existingSafetyStockDays,
    serviceLevel,
  } = inputs;

  if (avgDailyDemandUnits <= 0) {
    throw new RangeError('avgDailyDemandUnits must be positive');
  }

  const daysOfCoverRemaining = round1(currentInventoryUnits / avgDailyDemandUnits + existingSafetyStockDays);
  const coverageGapDays = Math.max(0, predictedDelayDays - daysOfCoverRemaining);

  const expectedStockoutInDays = coverageGapDays > 0 ? daysOfCoverRemaining : null;

  const additionalCoverageDays =
    coverageGapDays > 0 ? round1(coverageGapDays + PRIORITY_BUFFER_DAYS[cargoPriority]) : 0;

  const recommendedSafetyStockUnits = Math.ceil(
    additionalCoverageDays * avgDailyDemandUnits * SERVICE_LEVEL_FACTORS[serviceLevel],
  );

  return {
    affectedSkus: coverageGapDays > 0 ? [sku] : [],
    daysOfCoverRemaining,
    expectedStockoutInDays,
    additionalCoverageDays,
    recommendedSafetyStockUnits,
    postArrivalCoverageDays: round1(incomingCargoUnits / avgDailyDemandUnits),
    assumptions: [
      'Demand burns at a constant average daily rate; no demand variability input.',
      'The predicted delay is treated as deterministic, not a distribution.',
      `Service-level factor ${SERVICE_LEVEL_FACTORS[serviceLevel]} scales the buffer in place of a demand-sigma term.`,
      'Replenishment arrives as a single shipment of the incoming cargo quantity.',
    ],
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
