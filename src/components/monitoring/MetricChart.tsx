import { Minus, TrendingDown, TrendingUp, TriangleAlert } from 'lucide-react';
import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import SourceTag from '../SourceTag';
import { chartColors } from '../../domain/palette';
import { forecastTrend, seriesStats, thresholdBreached } from '../../domain/monitoring';
import type { RangeKey, SeriesPoint, SeriesSpec } from '../../domain/monitoring';

interface MetricChartProps {
  spec: SeriesSpec;
  points: SeriesPoint[];
  range: RangeKey;
  darkMode: boolean;
}

function formatTick(at: number, range: RangeKey): string {
  const date = new Date(at);
  if (range === '7d') return date.toLocaleDateString('en-SG', { weekday: 'short' });
  return date.toLocaleTimeString('en-SG', { hour: '2-digit', minute: '2-digit', hour12: false });
}

const TREND_ICONS = { rising: TrendingUp, falling: TrendingDown, steady: Minus } as const;

// One small multiple (plan 7.3): line, warning threshold, stats row, forecast
// trend, provenance, last updated. Recharts ignores Tailwind dark:, so all
// chart colors are explicit hex from the validated palette.
export default function MetricChart({ spec, points, range, darkMode }: MetricChartProps) {
  const colors = chartColors(darkMode);
  const stats = seriesStats(points);
  const trend = forecastTrend(points);

  if (!stats) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{spec.title}</h3>
          <SourceTag variant={spec.source} />
        </div>
        <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Collecting history for this window; snapshots persist as the app runs.
        </p>
        <p className="mt-4 text-[11px] text-slate-400 dark:text-slate-500">{spec.sourceDetail}</p>
      </div>
    );
  }

  const breached = thresholdBreached(stats, spec.threshold);
  const lineColor = breached ? colors.danger : colors.primary;
  const lastUpdated = new Date(points[points.length - 1]?.at ?? Date.now());
  const TrendIcon = trend ? TREND_ICONS[trend.direction] : Minus;

  return (
    <div
      className={`rounded-lg border bg-white p-3 shadow-sm dark:bg-slate-900 ${
        breached ? 'border-amber-400 dark:border-amber-600' : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          {spec.title}
          {breached && (
            <span title={`Warning threshold ${spec.threshold.value}${spec.unit} (${spec.threshold.direction}) breached`}>
              <TriangleAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </span>
          )}
        </h3>
        <SourceTag variant={spec.source} />
      </div>

      <p className="mt-1 text-xl font-semibold tabular-nums">
        {stats.current}
        <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">{spec.unit}</span>
      </p>

      <div className="h-24">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 6, right: 4, bottom: 0, left: -18 }}>
            <XAxis
              dataKey="at"
              tickFormatter={(at: number) => formatTick(at, range)}
              tick={{ fontSize: 9, fill: colors.mutedText }}
              stroke={colors.grid}
              minTickGap={40}
            />
            <YAxis tick={{ fontSize: 9, fill: colors.mutedText }} stroke={colors.grid} width={38} domain={['auto', 'auto']} />
            <Tooltip
              contentStyle={{
                backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                border: `1px solid ${colors.grid}`,
                borderRadius: 6,
                fontSize: 11,
                color: darkMode ? '#f1f5f9' : '#0f172a',
              }}
              labelFormatter={(at) => new Date(Number(at)).toLocaleString('en-SG', { dateStyle: 'short', timeStyle: 'short' })}
              formatter={(value) => [`${value}${spec.unit}`, spec.title]}
            />
            <ReferenceLine y={spec.threshold.value} stroke={colors.warning} strokeDasharray="4 3" />
            <Line type="monotone" dataKey="value" stroke={lineColor} strokeWidth={1.8} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span className="tabular-nums">
          min {stats.min} -- max {stats.max} -- avg {stats.avg}
        </span>
        <span className="flex items-center gap-1 tabular-nums" title={trend ? `Projected next: ${trend.projected}${spec.unit}` : undefined}>
          <TrendIcon className="h-3 w-3" aria-hidden="true" />
          {trend ? trend.direction : 'n/a'}
        </span>
      </div>
      <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
        Threshold {spec.threshold.direction === 'above' ? '>' : '<'} {spec.threshold.value}
        {spec.unit} -- updated {lastUpdated.toLocaleTimeString('en-SG', { hour12: false })}
      </p>
      <p className="text-[11px] text-slate-400 dark:text-slate-500">{spec.sourceDetail}</p>
    </div>
  );
}
