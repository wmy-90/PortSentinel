import { useMemo, useState } from 'react';
import MetricChart from '../components/monitoring/MetricChart';
import { filterLiveHistory } from '../domain/history';
import { MONITORING_SERIES, RANGES, buildSeries } from '../domain/monitoring';
import { useAppState } from '../state/AppState';
import type { RangeKey } from '../domain/monitoring';

const RANGE_KEYS: RangeKey[] = ['live', '24h', '7d'];

// Plan 7.3: small-multiples layout over the eight monitored series with a
// live / 24h / 7d window switch. Trends are folded in here -- there is no
// separate Trends view.
export default function Monitoring() {
  const { now, history, dark } = useAppState();
  const [range, setRange] = useState<RangeKey>('live');
  const [includeScenario, setIncludeScenario] = useState(false);

  const series = useMemo(
    () => MONITORING_SERIES.map((spec) => ({ spec, points: buildSeries(spec, now, range, history, includeScenario) })),
    [now, range, history, includeScenario],
  );
  const hiddenCount = history.length - filterLiveHistory(history).length;

  return (
    <div className="mx-auto max-w-7xl 2xl:max-w-none space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Eight operational series with warning thresholds and forecast trend.
        </p>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={includeScenario}
              onChange={(e) => setIncludeScenario(e.target.checked)}
              className="h-3.5 w-3.5"
            />
            Include scenario data
          </label>
          <div className="flex rounded-md border border-slate-300 dark:border-slate-700" role="group" aria-label="Trend window">
            {RANGE_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                aria-pressed={range === key}
                className={`px-3 py-1.5 text-xs font-medium first:rounded-l-md last:rounded-r-md ${
                  range === key
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {RANGES[key].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {includeScenario ? (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          History charts currently include snapshots recorded under simulated scenarios; values reflect drill inputs,
          not live conditions.
        </p>
      ) : hiddenCount > 0 ? (
        <p className="text-xs text-slate-400 dark:text-slate-500">
          {hiddenCount} scenario or legacy snapshot{hiddenCount === 1 ? '' : 's'} hidden from history charts.
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {series.map(({ spec, points }) => (
          <MetricChart key={spec.key} spec={spec} points={points} range={range} darkMode={dark} />
        ))}
      </div>

      <p className="text-xs text-slate-400 dark:text-slate-500">
        The Current / 24 hours / 7 days switch selects the time window only; each card's tag states its data source.
        Simulated series are sampled from the deterministic terminal telemetry model; computed series accumulate from
        persisted metric snapshots while the app runs.
      </p>
    </div>
  );
}
