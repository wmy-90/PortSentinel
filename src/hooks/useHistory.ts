import { useCallback, useEffect, useRef, useState } from 'react';
import { HISTORY_KEY, appendBounded, parseHistory, shouldSnapshot } from '../domain/history';
import type { HistorySnapshot } from '../domain/types';

const DEFAULT_INTERVAL_MS = 60_000;

// Persists size-bounded metric snapshots to localStorage on change + interval.
// `getSnapshot` returns the current metrics (or null while feeds are warming up).
export function useHistory(getSnapshot: () => HistorySnapshot | null, intervalMs = DEFAULT_INTERVAL_MS) {
  const [history, setHistory] = useState<HistorySnapshot[]>(() => parseHistory(localStorage.getItem(HISTORY_KEY)));
  const getSnapshotRef = useRef(getSnapshot);
  getSnapshotRef.current = getSnapshot;

  const record = useCallback(() => {
    const snapshot = getSnapshotRef.current();
    if (!snapshot) return;
    setHistory((current) => {
      if (!shouldSnapshot(current[current.length - 1], snapshot)) return current;
      const next = appendBounded(current, snapshot);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // Quota exceeded or storage unavailable -- keep in-memory history only.
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(record, intervalMs);
    return () => window.clearInterval(timer);
  }, [record, intervalMs]);

  const clear = useCallback(() => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      // Storage unavailable -- nothing to clear.
    }
  }, []);

  return { history, record, clear };
}
