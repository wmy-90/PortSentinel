import { COST_ASSUMPTIONS } from './costModel';
import type { OptionEstimates, OptionKey } from './types';

const MAX_COVERAGE_DAYS = 14;
const OPTION_KEYS: readonly OptionKey[] = ['wait', 'reroute', 'expedite'];

export interface ProjectionPoint {
  day: number;
  baseline: number;
  wait: number;
  reroute: number;
  expedite: number;
}

// Projects inventory coverage over a horizon: burns 1 day of coverage per day;
// each option's series jumps +REPLENISH_DAYS when its cargo arrives.
export function projectInventory({
  inventoryDays,
  options,
  horizonDays = 7,
  stepDays = 0.5,
}: {
  inventoryDays: number;
  options: OptionEstimates;
  horizonDays?: number;
  stepDays?: number;
}): ProjectionPoint[] {
  const series: ProjectionPoint[] = [];
  for (let day = 0; day <= horizonDays; day += stepDays) {
    const burned = Math.max(0, inventoryDays - day);
    const point: ProjectionPoint = {
      day,
      baseline: round1(burned),
      wait: 0,
      reroute: 0,
      expedite: 0,
    };
    for (const key of OPTION_KEYS) {
      const opt = options[key];
      const replenished = day >= opt.arrivalDay ? COST_ASSUMPTIONS.REPLENISH_DAYS : 0;
      // After arrival, remaining coverage = what was left at arrival + replenishment - burn since arrival.
      const value =
        day >= opt.arrivalDay
          ? Math.max(0, inventoryDays - opt.arrivalDay) + replenished - (day - opt.arrivalDay)
          : burned;
      point[key] = round1(Math.min(MAX_COVERAGE_DAYS, Math.max(0, value)));
    }
    series.push(point);
  }
  return series;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
