import { getTerminalTelemetry } from '../data/terminalOps';
import { filterLiveHistory } from './history';
import { WEATHER_SCORES } from './riskScore';
import type { HistorySnapshot, TerminalTelemetry } from './types';

// Series building and statistics for the Monitoring small-multiples view
// (plan 7.3). Simulated telemetry is a deterministic function of time, so its
// retrospective series are sampled directly from the generator; computed
// series come from persisted history snapshots and honestly show a
// "collecting" state until enough snapshots exist.

export type RangeKey = 'live' | '24h' | '7d';

// Time-range window only -- never a data-source selector. The first window is
// labelled "Current" (not "Live") so it cannot be read as a provenance claim;
// each card's SourceTag states the actual source regardless of range.
export const RANGES: Record<RangeKey, { label: string; durationMs: number; stepMs: number }> = {
  live: { label: 'Current', durationMs: 60 * 60_000, stepMs: 2 * 60_000 },
  '24h': { label: '24 hours', durationMs: 24 * 3_600_000, stepMs: 30 * 60_000 },
  '7d': { label: '7 days', durationMs: 7 * 24 * 3_600_000, stepMs: 3 * 3_600_000 },
};

export interface SeriesPoint {
  at: number;
  value: number;
}

export interface Threshold {
  value: number;
  // 'above': breach when the current value exceeds the threshold;
  // 'below': breach when it falls under (e.g. crane productivity).
  direction: 'above' | 'below';
}

export interface SeriesStats {
  current: number;
  min: number;
  max: number;
  avg: number;
}

export function seriesStats(points: SeriesPoint[]): SeriesStats | null {
  const last = points[points.length - 1];
  if (!last) return null;
  const values = points.map((p) => p.value);
  return {
    current: last.value,
    min: Math.min(...values),
    max: Math.max(...values),
    avg: Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10,
  };
}

export function thresholdBreached(stats: SeriesStats, threshold: Threshold): boolean {
  return threshold.direction === 'above' ? stats.current > threshold.value : stats.current < threshold.value;
}

export type TrendDirection = 'rising' | 'falling' | 'steady';

// Least-squares slope over the window, projected one step ahead. "Steady"
// when the projected move is under 2% of the observed range.
export function forecastTrend(points: SeriesPoint[]): { direction: TrendDirection; projected: number } | null {
  if (points.length < 3) return null;
  const n = points.length;
  const xs = points.map((_, i) => i);
  const ys = points.map((p) => p.value);
  const meanX = xs.reduce((s, x) => s + x, 0) / n;
  const meanY = ys.reduce((s, y) => s + y, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i] as number;
    const y = ys[i] as number;
    num += (x - meanX) * (y - meanY);
    den += (x - meanX) ** 2;
  }
  const slope = den === 0 ? 0 : num / den;
  const last = ys[n - 1] as number;
  const projected = Math.round((last + slope) * 10) / 10;
  const range = Math.max(...ys) - Math.min(...ys);
  const epsilon = Math.max(0.1, range * 0.02);
  const direction: TrendDirection = slope > epsilon ? 'rising' : slope < -epsilon ? 'falling' : 'steady';
  return { direction, projected };
}

// ---------------------------------------------------------------------------
// Sampling
// ---------------------------------------------------------------------------

export function sampleSimulated(
  now: Date,
  range: RangeKey,
  pick: (t: TerminalTelemetry) => number,
): SeriesPoint[] {
  const { durationMs, stepMs } = RANGES[range];
  const points: SeriesPoint[] = [];
  for (let at = now.getTime() - durationMs; at <= now.getTime(); at += stepMs) {
    points.push({ at, value: pick(getTerminalTelemetry(new Date(at))) });
  }
  return points;
}

export function sampleHistory(
  history: HistorySnapshot[],
  now: Date,
  range: RangeKey,
  pick: (s: HistorySnapshot) => number,
): SeriesPoint[] {
  const cutoff = now.getTime() - RANGES[range].durationMs;
  return history
    .map((s) => ({ at: Date.parse(s.at), value: pick(s) }))
    .filter((p) => Number.isFinite(p.at) && p.at >= cutoff)
    .sort((a, b) => a.at - b.at);
}

export function weatherSeverityScore(snapshot: HistorySnapshot): number {
  return WEATHER_SCORES[snapshot.weatherRisk];
}

// ---------------------------------------------------------------------------
// The eight monitored series (plan 7.3)
// ---------------------------------------------------------------------------

export interface SeriesSpec {
  key: string;
  title: string;
  unit: string;
  source: 'simulated' | 'computed';
  // What the values are derived from, shown on the card so a Simulated or
  // Computed tag is never mistaken for live Tuas data.
  sourceDetail: string;
  threshold: Threshold;
  // Simulated series sample the deterministic generator; history series read
  // persisted snapshots.
  kind: 'simulated' | 'history';
  pickTelemetry?: (t: TerminalTelemetry) => number;
  pickSnapshot?: (s: HistorySnapshot) => number;
}

export const MONITORING_SERIES: SeriesSpec[] = [
  {
    key: 'berthOccupancy',
    title: 'Berth occupancy',
    unit: '%',
    source: 'simulated',
    sourceDetail: 'Simulated terminal telemetry (no public berth feed exists)',
    threshold: { value: 85, direction: 'above' },
    kind: 'history',
    pickSnapshot: (s) => s.avgBerthOccupancyPct,
  },
  {
    key: 'queueLength',
    title: 'Vessel queue length',
    unit: 'vessels',
    source: 'simulated',
    sourceDetail: 'Deterministic simulated telemetry model',
    threshold: { value: 8, direction: 'above' },
    kind: 'simulated',
    pickTelemetry: (t) => t.vesselQueueLength,
  },
  {
    key: 'avgWait',
    title: 'Average waiting time',
    unit: 'h',
    source: 'computed',
    sourceDetail: 'Derived from the effective berth wait (scenario, sliders, or simulated queue)',
    threshold: { value: 24, direction: 'above' },
    kind: 'history',
    pickSnapshot: (s) => s.berthWaitHours,
  },
  {
    key: 'yard',
    title: 'Yard utilisation',
    unit: '%',
    source: 'simulated',
    sourceDetail: 'Deterministic simulated telemetry model',
    threshold: { value: 80, direction: 'above' },
    kind: 'simulated',
    pickTelemetry: (t) => t.yardUtilisationPct,
  },
  {
    key: 'crane',
    title: 'Crane productivity',
    unit: 'moves/h',
    source: 'simulated',
    sourceDetail: 'Deterministic simulated telemetry model',
    threshold: { value: 27, direction: 'below' },
    kind: 'simulated',
    pickTelemetry: (t) => t.craneProductivityMovesPerHour,
  },
  {
    key: 'weather',
    title: 'Weather severity',
    unit: '/100',
    source: 'computed',
    sourceDetail: 'Derived from the effective weather risk (deterministic weather model, or scenario)',
    threshold: { value: 70, direction: 'above' },
    kind: 'history',
    pickSnapshot: weatherSeverityScore,
  },
  {
    key: 'reeferDwell',
    title: 'Reefer dwell time',
    unit: 'h',
    source: 'simulated',
    sourceDetail: 'Deterministic simulated telemetry model',
    threshold: { value: 36, direction: 'above' },
    kind: 'simulated',
    pickTelemetry: (t) => t.reeferDwellHours,
  },
  {
    key: 'equipment',
    title: 'Equipment availability',
    unit: '%',
    source: 'simulated',
    sourceDetail: 'Deterministic simulated telemetry model',
    threshold: { value: 90, direction: 'below' },
    kind: 'simulated',
    pickTelemetry: (t) => t.equipmentAvailabilityPct,
  },
];

export function buildSeries(
  spec: SeriesSpec,
  now: Date,
  range: RangeKey,
  history: HistorySnapshot[],
  // History series show live-mode snapshots only by default; scenario-drill
  // (and pre-stamp legacy) snapshots are opt-in so live trends stay live.
  includeScenario = false,
): SeriesPoint[] {
  if (spec.kind === 'simulated' && spec.pickTelemetry) {
    return sampleSimulated(now, range, spec.pickTelemetry);
  }
  if (spec.kind === 'history' && spec.pickSnapshot) {
    const source = includeScenario ? history : filterLiveHistory(history);
    return sampleHistory(source, now, range, spec.pickSnapshot);
  }
  return [];
}
