import type { InterventionOption } from './types';

// Deterministic ranking of intervention options. Each option accrues a
// weighted penalty from four normalised 0-100 components; score = 100 - penalty.
//   COST      0.30  -- total cost relative to the most expensive option in the set
//   DELAY     0.25  -- delay impact, saturating at DELAY_SATURATION_HOURS
//   CARGO     0.25  -- cargo risk score (already 0-100)
//   INVENTORY 0.20  -- inventory impact score (already 0-100)
// Infeasible options always rank below feasible ones regardless of score.
export const RANK_WEIGHTS = {
  COST: 0.3,
  DELAY: 0.25,
  CARGO: 0.25,
  INVENTORY: 0.2,
} as const;

export const DELAY_SATURATION_HOURS = 48;

export interface RankedIntervention extends InterventionOption {
  score: number;
  isRecommended: boolean;
}

export function rankInterventions(options: InterventionOption[]): RankedIntervention[] {
  if (options.length === 0) return [];

  const maxCost = Math.max(...options.map((o) => o.costSGD));

  const scored = options.map((option) => {
    const costPenalty = maxCost > 0 ? (option.costSGD / maxCost) * 100 : 0;
    const delayPenalty = Math.min(100, (Math.max(0, option.delayImpactHours) / DELAY_SATURATION_HOURS) * 100);
    const penalty =
      costPenalty * RANK_WEIGHTS.COST +
      delayPenalty * RANK_WEIGHTS.DELAY +
      option.cargoRiskScore * RANK_WEIGHTS.CARGO +
      option.inventoryImpactScore * RANK_WEIGHTS.INVENTORY;
    return { ...option, score: Math.round(100 - penalty), isRecommended: false };
  });

  scored.sort((a, b) => {
    if (a.feasible !== b.feasible) return a.feasible ? -1 : 1;
    if (a.score !== b.score) return b.score - a.score;
    return a.costSGD - b.costSGD;
  });

  const top = scored[0];
  if (top && top.feasible) top.isRecommended = true;

  return scored;
}
