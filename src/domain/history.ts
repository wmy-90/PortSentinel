import type { HistorySnapshot } from './types';

// v2: quarantines snapshots recorded in the live-feed era so the stable
// deterministic trend is not polluted by old swinging values.
export const HISTORY_KEY = 'portsentinel.history.v2';
export const HISTORY_MAX = 500;

export function shouldSnapshot(prev: HistorySnapshot | undefined, next: HistorySnapshot): boolean {
  if (!prev) return true;
  return (
    prev.resilience !== next.resilience ||
    prev.riskTotal !== next.riskTotal ||
    prev.berthWaitHours !== next.berthWaitHours ||
    prev.weatherRisk !== next.weatherRisk ||
    prev.avgBerthOccupancyPct !== next.avgBerthOccupancyPct ||
    prev.disruptionCount !== next.disruptionCount ||
    prev.live !== next.live
  );
}

export function appendBounded(
  history: HistorySnapshot[],
  snapshot: HistorySnapshot,
  max = HISTORY_MAX,
): HistorySnapshot[] {
  return [...history, snapshot].slice(-max);
}

// 'live' historically meant "recorded under live feeds"; it now means
// "recorded under the baseline simulation, no scenario overlay".
export type SnapshotMode = 'live' | 'scenario' | 'unknown';

// Snapshots persisted before the mode stamp existed have no `live` field;
// they must never pass as baseline data, so they classify as 'unknown'.
export function snapshotMode(snapshot: HistorySnapshot): SnapshotMode {
  if (snapshot.live === true) return 'live';
  if (snapshot.live === false) return 'scenario';
  return 'unknown';
}

// Baseline trend surfaces (Monitoring history series, cockpit sparkline) must
// not replay values computed from scenario inputs; unknown-mode snapshots are
// excluded too rather than guessed baseline.
export function filterLiveHistory(history: HistorySnapshot[]): HistorySnapshot[] {
  return history.filter((s) => snapshotMode(s) === 'live');
}

export function parseHistory(raw: string | null): HistorySnapshot[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HistorySnapshot =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as HistorySnapshot).at === 'string' &&
        typeof (item as HistorySnapshot).resilience === 'number' &&
        typeof (item as HistorySnapshot).riskTotal === 'number',
    );
  } catch {
    return [];
  }
}
