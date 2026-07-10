import { useMemo } from 'react';
import { BadgeCheck, TriangleAlert } from 'lucide-react';
import Panel from './Panel';
import SourceTag from './SourceTag';
import { formatSGD } from '../domain/costModel';
import { optimize } from '../domain/optimizer';
import { useAppState } from '../state/AppState';
import type { OptionKey } from '../domain/types';

const OPTION_LABELS: Record<OptionKey, string> = {
  wait: 'Wait for berth',
  reroute: 'Reroute',
  expedite: 'Expedite',
};

// Deterministic what-if optimizer (flagship support, plan 5.3): re-ranks the
// wait / reroute / expedite options on every derived-input change, so the
// recommendation flips live while the sliders move.
export default function OptimizerPanel() {
  const { derived, scenario } = useAppState();
  const inputs = useMemo(
    () => ({
      effectiveBerthWait: derived.effectiveInputs.berthWait,
      effectiveWeatherRisk: derived.effectiveInputs.weatherRisk,
      inventoryDays: derived.effectiveInputs.inventoryDays,
      rerouteCost: scenario.active.rerouteCost,
      alternatePort: scenario.active.alternatePort,
    }),
    [derived.effectiveInputs, scenario.active.rerouteCost, scenario.active.alternatePort],
  );
  const result = useMemo(() => optimize(inputs), [inputs]);

  return (
    <Panel title="Decision optimizer" actions={<SourceTag variant="computed" />}>
      <ul className="space-y-2">
        {result.ranking.map((option) => {
          const recommended = result.best === option.option;
          return (
            <li
              key={option.option}
              className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm ${
                recommended
                  ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/40'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <span className="flex items-center gap-2">
                {recommended && <BadgeCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}
                <span className="font-medium">{OPTION_LABELS[option.option]}</span>
                {!option.viable && (
                  <span
                    className="flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-300"
                    title="Projected stockout before cargo arrives"
                  >
                    <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                    stockout risk
                  </span>
                )}
              </span>
              <span className="tabular-nums text-slate-600 dark:text-slate-400">
                {formatSGD(option.totalCost)} -- day {option.arrivalDay}
              </span>
            </li>
          );
        })}
      </ul>
      {result.best === null && (
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
          No option avoids a stockout at current inventory; cheapest fallback is {OPTION_LABELS[result.cheapestOverall]}.
        </p>
      )}
      <div className="mt-3 space-y-1 border-t border-slate-200 pt-2 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <p>
          {result.crossovers.rerouteOvertakesWaitAtHours !== null
            ? `Rerouting beats waiting once berth wait exceeds ${result.crossovers.rerouteOvertakesWaitAtHours}h.`
            : 'Rerouting never beats waiting within the 96h scan.'}
        </p>
        <p>
          {result.crossovers.expediteOvertakesWaitAtHours !== null
            ? `Expediting beats waiting once berth wait exceeds ${result.crossovers.expediteOvertakesWaitAtHours}h.`
            : 'Expediting never beats waiting within the 96h scan.'}
        </p>
      </div>
    </Panel>
  );
}
