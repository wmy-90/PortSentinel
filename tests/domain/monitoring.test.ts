import { describe, expect, it } from 'vitest';
import {
  MONITORING_SERIES,
  RANGES,
  buildSeries,
  forecastTrend,
  sampleHistory,
  sampleSimulated,
  seriesStats,
  thresholdBreached,
} from '../../src/domain/monitoring';
import type { HistorySnapshot } from '../../src/domain/types';

const NOW = new Date('2026-07-05T12:00:00Z');

function snapshot(minutesAgo: number, patch: Partial<HistorySnapshot> = {}): HistorySnapshot {
  return {
    at: new Date(NOW.getTime() - minutesAgo * 60_000).toISOString(),
    resilience: 60,
    riskTotal: 40,
    berthWaitHours: 10,
    weatherRisk: 'Medium',
    avgBerthOccupancyPct: 75,
    disruptionCount: 1,
    ...patch,
  };
}

describe('seriesStats and thresholds', () => {
  it('computes current, min, max, avg', () => {
    const stats = seriesStats([
      { at: 1, value: 10 },
      { at: 2, value: 30 },
      { at: 3, value: 20 },
    ]);
    expect(stats).toEqual({ current: 20, min: 10, max: 30, avg: 20 });
    expect(seriesStats([])).toBeNull();
  });

  it('handles both threshold directions', () => {
    const stats = { current: 88, min: 0, max: 100, avg: 50 };
    expect(thresholdBreached(stats, { value: 85, direction: 'above' })).toBe(true);
    expect(thresholdBreached(stats, { value: 90, direction: 'below' })).toBe(true);
    expect(thresholdBreached(stats, { value: 85, direction: 'below' })).toBe(false);
  });
});

describe('forecastTrend', () => {
  it('detects rising, falling, and steady series', () => {
    const rising = [10, 20, 30, 40].map((value, i) => ({ at: i, value }));
    const falling = [40, 30, 20, 10].map((value, i) => ({ at: i, value }));
    const steady = [20, 20.1, 19.9, 20].map((value, i) => ({ at: i, value }));
    expect(forecastTrend(rising)?.direction).toBe('rising');
    expect(forecastTrend(rising)?.projected).toBe(50);
    expect(forecastTrend(falling)?.direction).toBe('falling');
    expect(forecastTrend(steady)?.direction).toBe('steady');
    expect(forecastTrend([{ at: 0, value: 1 }])).toBeNull();
  });
});

describe('sampling', () => {
  it('samples the simulated generator deterministically over each range', () => {
    for (const range of ['live', '24h', '7d'] as const) {
      const a = sampleSimulated(NOW, range, (t) => t.vesselQueueLength);
      const b = sampleSimulated(new Date(NOW), range, (t) => t.vesselQueueLength);
      expect(a).toEqual(b);
      expect(a.length).toBe(Math.floor(RANGES[range].durationMs / RANGES[range].stepMs) + 1);
    }
  });

  it('windows history snapshots by range and sorts ascending', () => {
    const history = [snapshot(0), snapshot(30), snapshot(90), snapshot(60 * 25)];
    const live = sampleHistory(history, NOW, 'live', (s) => s.berthWaitHours);
    expect(live).toHaveLength(2);
    const day = sampleHistory(history, NOW, '24h', (s) => s.berthWaitHours);
    expect(day).toHaveLength(3);
    expect(day.every((p, i) => i === 0 || p.at >= (day[i - 1]?.at ?? 0))).toBe(true);
  });
});

describe('RANGES', () => {
  it('is a time-range switch: the first window is labelled Current, never Live', () => {
    expect(RANGES.live.label).toBe('Current');
    expect(RANGES['24h'].label).toBe('24 hours');
    expect(RANGES['7d'].label).toBe('7 days');
  });
});

describe('MONITORING_SERIES provenance', () => {
  it('never claims a live source and always states a derivation', () => {
    for (const spec of MONITORING_SERIES) {
      expect(['simulated', 'computed'], spec.key).toContain(spec.source);
      expect(spec.sourceDetail.length, spec.key).toBeGreaterThan(0);
    }
  });

  it('computed series say what they are derived from', () => {
    for (const spec of MONITORING_SERIES.filter((s) => s.source === 'computed')) {
      expect(spec.sourceDetail, spec.key).toMatch(/^Derived from/);
    }
  });

  it('simulated series name the simulated model', () => {
    for (const spec of MONITORING_SERIES.filter((s) => s.source === 'simulated')) {
      expect(spec.sourceDetail.toLowerCase(), spec.key).toContain('simulated');
    }
  });
});

describe('stats windowing', () => {
  it('computes min/max/avg from the visible window only', () => {
    // A 40h spike sits outside the current (1h) window; stats must ignore it.
    const history = [
      snapshot(90, { berthWaitHours: 40, live: true }),
      snapshot(30, { berthWaitHours: 10, live: true }),
      snapshot(0, { berthWaitHours: 6, live: true }),
    ];
    const points = sampleHistory(history.filter((s) => s.live), NOW, 'live', (s) => s.berthWaitHours);
    const stats = seriesStats(points);
    expect(stats).toEqual({ current: 6, min: 6, max: 10, avg: 8 });
  });
});

describe('MONITORING_SERIES', () => {
  it('covers the eight required series', () => {
    expect(MONITORING_SERIES.map((s) => s.key)).toEqual([
      'berthOccupancy',
      'queueLength',
      'avgWait',
      'yard',
      'crane',
      'weather',
      'reeferDwell',
      'equipment',
    ]);
  });

  it('builds points for every spec', () => {
    const history = [snapshot(10, { live: true }), snapshot(5, { live: true }), snapshot(0, { live: true })];
    for (const spec of MONITORING_SERIES) {
      const points = buildSeries(spec, NOW, 'live', history);
      expect(points.length, spec.key).toBeGreaterThanOrEqual(3);
      expect(points.every((p) => Number.isFinite(p.value)), spec.key).toBe(true);
    }
  });

  it('maps weather risk labels onto the severity scale', () => {
    const history = [
      snapshot(5, { weatherRisk: 'High', live: true }),
      snapshot(0, { weatherRisk: 'Low', live: true }),
    ];
    const spec = MONITORING_SERIES.find((s) => s.key === 'weather');
    const points = buildSeries(spec as never, NOW, 'live', history);
    expect(points.map((p) => p.value)).toEqual([90, 20]);
  });

  it('excludes scenario and legacy snapshots from history series by default', () => {
    const history = [
      snapshot(10, { berthWaitHours: 6, live: true, scenario: 'Baseline Operations' }),
      snapshot(5, { berthWaitHours: 40, live: false, scenario: 'Typhoon Yagi' }),
      snapshot(0, { berthWaitHours: 30 }), // legacy, unstamped
    ];
    const spec = MONITORING_SERIES.find((s) => s.key === 'avgWait');
    const points = buildSeries(spec as never, NOW, 'live', history);
    expect(points.map((p) => p.value)).toEqual([6]);
  });

  it('includes scenario snapshots only when explicitly requested', () => {
    const history = [
      snapshot(10, { berthWaitHours: 6, live: true }),
      snapshot(5, { berthWaitHours: 40, live: false, scenario: 'Typhoon Yagi' }),
    ];
    const spec = MONITORING_SERIES.find((s) => s.key === 'avgWait');
    const points = buildSeries(spec as never, NOW, 'live', history, true);
    expect(points.map((p) => p.value)).toEqual([6, 40]);
  });

  it('leaves simulated-generator series unaffected by the scenario filter', () => {
    const spec = MONITORING_SERIES.find((s) => s.key === 'yard');
    const a = buildSeries(spec as never, NOW, 'live', [], false);
    const b = buildSeries(spec as never, NOW, 'live', [], true);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(0);
  });
});
