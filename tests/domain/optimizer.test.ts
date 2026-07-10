import { describe, expect, it } from 'vitest';
import type { CostModelInputs } from '../../src/domain/costModel';
import { optimize } from '../../src/domain/optimizer';

const YAGI: CostModelInputs = {
  effectiveBerthWait: 28,
  effectiveWeatherRisk: 'High',
  inventoryDays: 2.3,
  rerouteCost: 'Medium',
  alternatePort: 'Port Klang',
};

describe('optimize', () => {
  it('picks the cheapest viable option under Typhoon Yagi inputs', () => {
    const r = optimize(YAGI);
    // Waiting is cheapest overall but causes a stockout; expedite is the cheapest viable.
    expect(r.best).toBe('expedite');
    expect(r.cheapestOverall).toBe('wait');
    expect(r.ranking.map((o) => o.option)).toEqual(['wait', 'expedite', 'reroute']);
    expect(r.ranking.map((o) => o.totalCost)).toEqual([30500, 68000, 106000]);
  });

  it('solves the berth-wait crossover thresholds from the cost formulas', () => {
    const r = optimize(YAGI);
    // Reroute (S$106k all-in) overtakes waiting once berth wait reaches 83h.
    expect(r.crossovers.rerouteOvertakesWaitAtHours).toBe(83);
    // Expedite (S$68k all-in) overtakes waiting once berth wait reaches 55.5h.
    expect(r.crossovers.expediteOvertakesWaitAtHours).toBe(55.5);
  });

  it('prefers waiting when everything is viable and cheap', () => {
    const r = optimize({
      effectiveBerthWait: 6,
      effectiveWeatherRisk: 'Low',
      inventoryDays: 10,
      rerouteCost: 'Low',
      alternatePort: 'N/A',
    });
    expect(r.best).toBe('wait');
    expect(r.cheapestOverall).toBe('wait');
  });

  it('returns null crossovers when an option never overtakes within the scan window', () => {
    const r = optimize({
      effectiveBerthWait: 6,
      effectiveWeatherRisk: 'Low',
      inventoryDays: 10,
      rerouteCost: 'Low',
      alternatePort: 'N/A',
    });
    // With 10 days of inventory nothing stocks out below 96h, so waiting stays cheapest.
    expect(r.crossovers.rerouteOvertakesWaitAtHours).toBeNull();
    expect(r.crossovers.expediteOvertakesWaitAtHours).toBeNull();
  });

  it('returns best null when no option avoids a stockout', () => {
    const r = optimize({ ...YAGI, inventoryDays: 0.5 });
    expect(r.best).toBeNull();
    expect(r.cheapestOverall).toBeDefined();
  });
});
