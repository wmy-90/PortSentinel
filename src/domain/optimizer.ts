import { estimateOptions } from './costModel.js';
import type { CostModelInputs } from './costModel.js';
import type { OptionKey } from './types';

const OPTION_KEYS: readonly OptionKey[] = ['wait', 'reroute', 'expedite'];

export interface RankedCostOption {
  option: OptionKey;
  totalCost: number;
  arrivalDay: number;
  viable: boolean;
}

export interface OptimizerResult {
  // Cheapest viable option; null when nothing avoids a stockout.
  best: OptionKey | null;
  // Cheapest option regardless of viability (the fallback when best is null).
  cheapestOverall: OptionKey;
  ranking: RankedCostOption[];
  // Smallest berth wait (hours) at which the option's total cost stops
  // exceeding waiting's total cost; null if it never crosses within the scan.
  crossovers: {
    rerouteOvertakesWaitAtHours: number | null;
    expediteOvertakesWaitAtHours: number | null;
  };
}

export interface OptimizerScanOptions {
  scanMaxHours?: number;
  scanStepHours?: number;
}

export function optimize(inputs: CostModelInputs, scan: OptimizerScanOptions = {}): OptimizerResult {
  const { scanMaxHours = 96, scanStepHours = 0.5 } = scan;
  const options = estimateOptions(inputs);

  const ranking: RankedCostOption[] = OPTION_KEYS.map((option) => ({
    option,
    totalCost: options[option].totalCost,
    arrivalDay: options[option].arrivalDay,
    viable: options[option].viable,
  })).sort((a, b) => a.totalCost - b.totalCost || a.arrivalDay - b.arrivalDay);

  const cheapest = ranking[0];
  if (!cheapest) throw new Error('Optimizer requires at least one option');

  const crossover = (option: Exclude<OptionKey, 'wait'>): number | null => {
    for (let h = 0; h <= scanMaxHours; h += scanStepHours) {
      const est = estimateOptions({ ...inputs, effectiveBerthWait: h });
      if (est[option].totalCost <= est.wait.totalCost) return h;
    }
    return null;
  };

  return {
    best: ranking.find((r) => r.viable)?.option ?? null,
    cheapestOverall: cheapest.option,
    ranking,
    crossovers: {
      rerouteOvertakesWaitAtHours: crossover('reroute'),
      expediteOvertakesWaitAtHours: crossover('expedite'),
    },
  };
}
