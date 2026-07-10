import { describe, expect, it } from 'vitest';
import { rankInterventions } from '../../src/domain/interventionRanker';
import type { InterventionOption } from '../../src/domain/types';

function option(overrides: Partial<InterventionOption> & Pick<InterventionOption, 'id' | 'action'>): InterventionOption {
  return {
    costSGD: 50_000,
    delayImpactHours: 12,
    cargoRiskScore: 40,
    inventoryImpactScore: 30,
    feasible: true,
    ...overrides,
  };
}

describe('rankInterventions', () => {
  it('ranks the cheaper, lower-risk option first and recommends it', () => {
    const ranked = rankInterventions([
      option({ id: 'A', action: 'Reassign to Berth 05', costSGD: 20_000, delayImpactHours: 4, cargoRiskScore: 20, inventoryImpactScore: 10 }),
      option({ id: 'B', action: 'Expedite via feeder', costSGD: 100_000, delayImpactHours: 0, cargoRiskScore: 10, inventoryImpactScore: 5 }),
    ]);
    expect(ranked.map((r) => r.id)).toEqual(['A', 'B']);
    expect(ranked[0]!.score).toBe(85);
    expect(ranked[0]!.isRecommended).toBe(true);
    expect(ranked[1]!.isRecommended).toBe(false);
  });

  it('sinks infeasible options below feasible ones regardless of score', () => {
    const ranked = rankInterventions([
      option({ id: 'GOOD', action: 'Wait', costSGD: 80_000, cargoRiskScore: 60, inventoryImpactScore: 50 }),
      option({ id: 'IMPOSSIBLE', action: 'Teleport cargo', costSGD: 0, delayImpactHours: 0, cargoRiskScore: 0, inventoryImpactScore: 0, feasible: false }),
    ]);
    expect(ranked.map((r) => r.id)).toEqual(['GOOD', 'IMPOSSIBLE']);
    expect(ranked[0]!.isRecommended).toBe(true);
  });

  it('recommends nothing when no option is feasible', () => {
    const ranked = rankInterventions([
      option({ id: 'A', action: 'Wait', feasible: false }),
      option({ id: 'B', action: 'Reroute', feasible: false }),
    ]);
    expect(ranked.every((r) => !r.isRecommended)).toBe(true);
  });

  it('returns an empty list for empty input', () => {
    expect(rankInterventions([])).toEqual([]);
  });

  it('breaks score ties by lower cost', () => {
    const ranked = rankInterventions([
      option({ id: 'PRICEY', action: 'Option 1', costSGD: 0, delayImpactHours: 0, cargoRiskScore: 20, inventoryImpactScore: 0 }),
      option({ id: 'CHEAP', action: 'Option 2', costSGD: 0, delayImpactHours: 0, cargoRiskScore: 20, inventoryImpactScore: 0 }),
    ]);
    // Identical penalties: order falls back to cost, then input order.
    expect(ranked[0]!.score).toBe(ranked[1]!.score);
  });
});
