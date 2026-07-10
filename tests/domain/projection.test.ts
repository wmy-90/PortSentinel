import { describe, expect, it } from 'vitest';
import { estimateOptions } from '../../src/domain/costModel';
import type { CostModelInputs } from '../../src/domain/costModel';
import { projectInventory } from '../../src/domain/projection';

const YAGI: CostModelInputs = {
  effectiveBerthWait: 28,
  effectiveWeatherRisk: 'High',
  inventoryDays: 2.3,
  rerouteCost: 'Medium',
  alternatePort: 'Port Klang',
};

describe('projectInventory', () => {
  const options = estimateOptions(YAGI);
  const series = projectInventory({ inventoryDays: 2.3, options });

  it('spans the full horizon in half-day steps', () => {
    expect(series[0]!.day).toBe(0);
    expect(series[series.length - 1]!.day).toBe(7);
    expect(series).toHaveLength(15);
  });

  it('starts every series at current inventory', () => {
    expect(series[0]).toMatchObject({ baseline: 2.3, wait: 2.3, reroute: 2.3, expedite: 2.3 });
  });

  it('burns the baseline to zero and keeps it there', () => {
    const day3 = series.find((p) => p.day === 3)!;
    const day7 = series.find((p) => p.day === 7)!;
    expect(day3.baseline).toBe(0);
    expect(day7.baseline).toBe(0);
  });

  it('replenishes each option after its arrival day', () => {
    const day25 = series.find((p) => p.day === 2.5)!;
    // Reroute arrives day 2, so by 2.5 it has been replenished (+7d, minus 0.5d burn since arrival).
    expect(day25.reroute).toBeGreaterThan(5);
    // Wait arrives day 2.7, still burning at 2.5 (already at 0 since inventory was 2.3).
    expect(day25.wait).toBe(0);
    const day3 = series.find((p) => p.day === 3)!;
    expect(day3.wait).toBeGreaterThan(5); // arrived at 2.7, replenished
  });

  it('clamps coverage between 0 and 14 days', () => {
    const big = projectInventory({
      inventoryDays: 13,
      options: estimateOptions({ ...YAGI, inventoryDays: 13 }),
    });
    for (const point of big) {
      for (const key of ['baseline', 'wait', 'reroute', 'expedite'] as const) {
        expect(point[key]).toBeGreaterThanOrEqual(0);
        expect(point[key]).toBeLessThanOrEqual(14);
      }
    }
  });
});
