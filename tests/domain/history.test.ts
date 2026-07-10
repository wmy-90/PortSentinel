import { describe, expect, it } from 'vitest';
import {
  HISTORY_MAX,
  appendBounded,
  filterLiveHistory,
  parseHistory,
  shouldSnapshot,
  snapshotMode,
} from '../../src/domain/history';
import type { HistorySnapshot } from '../../src/domain/types';

function snap(overrides: Partial<HistorySnapshot> = {}): HistorySnapshot {
  return {
    at: '2026-07-05T12:00:00Z',
    resilience: 70,
    riskTotal: 30,
    berthWaitHours: 6,
    weatherRisk: 'Low',
    avgBerthOccupancyPct: 60,
    disruptionCount: 1,
    ...overrides,
  };
}

describe('shouldSnapshot', () => {
  it('always records the first snapshot', () => {
    expect(shouldSnapshot(undefined, snap())).toBe(true);
  });

  it('skips when nothing meaningful changed', () => {
    expect(shouldSnapshot(snap(), snap({ at: '2026-07-05T12:01:00Z' }))).toBe(false);
  });

  it('records when a tracked metric changes', () => {
    expect(shouldSnapshot(snap(), snap({ riskTotal: 45 }))).toBe(true);
    expect(shouldSnapshot(snap(), snap({ weatherRisk: 'High' }))).toBe(true);
  });

  it('records a mode flip even when metrics are unchanged', () => {
    expect(shouldSnapshot(snap({ live: true }), snap({ live: false }))).toBe(true);
    expect(shouldSnapshot(snap({ live: true }), snap({ live: true, at: '2026-07-05T12:01:00Z' }))).toBe(false);
  });
});

describe('appendBounded', () => {
  it('drops the oldest entries beyond the size bound', () => {
    const history = Array.from({ length: HISTORY_MAX }, (_, i) => snap({ resilience: i }));
    const next = appendBounded(history, snap({ resilience: 999 }));
    expect(next).toHaveLength(HISTORY_MAX);
    expect(next[next.length - 1]!.resilience).toBe(999);
    expect(next[0]!.resilience).toBe(1);
  });
});

describe('parseHistory', () => {
  it('parses a valid stored array', () => {
    const stored = JSON.stringify([snap(), snap({ resilience: 60 })]);
    expect(parseHistory(stored)).toHaveLength(2);
  });

  it('returns empty for null, malformed JSON, and non-arrays', () => {
    expect(parseHistory(null)).toEqual([]);
    expect(parseHistory('{not json')).toEqual([]);
    expect(parseHistory('{"a":1}')).toEqual([]);
  });

  it('filters entries that do not look like snapshots', () => {
    const stored = JSON.stringify([snap(), { junk: true }, 42]);
    expect(parseHistory(stored)).toHaveLength(1);
  });

  it('keeps parsing snapshots persisted before the mode stamp existed', () => {
    const legacy = snap();
    delete (legacy as Partial<HistorySnapshot>).scenario;
    delete (legacy as Partial<HistorySnapshot>).live;
    expect(parseHistory(JSON.stringify([legacy]))).toHaveLength(1);
  });
});

describe('snapshotMode', () => {
  it('classifies live, scenario, and legacy snapshots', () => {
    expect(snapshotMode(snap({ live: true, scenario: 'Baseline Operations' }))).toBe('live');
    expect(snapshotMode(snap({ live: false, scenario: 'Typhoon Yagi' }))).toBe('scenario');
    expect(snapshotMode(snap())).toBe('unknown');
  });
});

describe('filterLiveHistory', () => {
  it('keeps only live-stamped snapshots; scenario and legacy are excluded', () => {
    const history = [
      snap({ live: true, scenario: 'Baseline Operations', resilience: 70 }),
      snap({ live: false, scenario: 'Typhoon Yagi', resilience: 20 }),
      snap({ resilience: 55 }), // pre-stamp legacy: must never pass as live
    ];
    const live = filterLiveHistory(history);
    expect(live).toHaveLength(1);
    expect(live[0]!.resilience).toBe(70);
  });
});
