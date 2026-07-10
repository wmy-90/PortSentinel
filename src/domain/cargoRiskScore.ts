import { riskLevelFor } from './riskScore';
import type { CargoProfile, CargoUrgency, InventoryDependency, RiskLevel } from './types';

// Deterministic 0-100 cargo exposure score.
// Base exposure is a weighted blend of four components, then scaled by delay:
//   MEDICAL    0.30  -- any medical cargo on board maximises this component
//   REEFER     0.25  -- reefer share of the load (25%+ reefer share saturates)
//   URGENCY    0.25  -- cargo urgency scale
//   DEPENDENCY 0.20  -- downstream inventory dependency
// With no delay the base is held at half exposure (latent risk); exposure
// reaches 1.0 at DELAY_FULL_EXPOSURE_HOURS.
export const CARGO_RISK_WEIGHTS = {
  MEDICAL: 0.3,
  REEFER: 0.25,
  URGENCY: 0.25,
  DEPENDENCY: 0.2,
} as const;

export const DELAY_FULL_EXPOSURE_HOURS = 48;

const URGENCY_SCORES: Record<CargoUrgency, number> = { Normal: 20, High: 60, Critical: 100 };
const DEPENDENCY_SCORES: Record<InventoryDependency, number> = { none: 0, partial: 50, critical: 100 };

export interface CargoRiskInputs {
  profile: CargoProfile;
  predictedDelayHours: number;
}

export interface CargoRisk {
  total: number;
  level: RiskLevel;
  exposure: number;
  components: {
    medicalScore: number;
    reeferScore: number;
    urgencyScore: number;
    dependencyScore: number;
  };
}

export function calcCargoRiskScore({ profile, predictedDelayHours }: CargoRiskInputs): CargoRisk {
  const medicalScore = profile.medicalContainers > 0 ? 100 : 0;

  const reeferShare = profile.containers > 0 ? profile.reefers / profile.containers : 0;
  const reeferScore = Math.min(100, Math.round(reeferShare * 400));

  const urgencyScore = URGENCY_SCORES[profile.urgency];
  const dependencyScore = DEPENDENCY_SCORES[profile.inventoryDependency];

  const base =
    medicalScore * CARGO_RISK_WEIGHTS.MEDICAL +
    reeferScore * CARGO_RISK_WEIGHTS.REEFER +
    urgencyScore * CARGO_RISK_WEIGHTS.URGENCY +
    dependencyScore * CARGO_RISK_WEIGHTS.DEPENDENCY;

  const exposure = Math.min(1, 0.5 + (Math.max(0, predictedDelayHours) / DELAY_FULL_EXPOSURE_HOURS) * 0.5);
  const total = Math.round(base * exposure);

  return {
    total,
    level: riskLevelFor(total),
    exposure,
    components: { medicalScore, reeferScore, urgencyScore, dependencyScore },
  };
}
