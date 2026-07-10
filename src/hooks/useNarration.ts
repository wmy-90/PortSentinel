import { useEffect, useRef, useState } from 'react';
import type { ResilienceScore } from '../domain/resilienceScore';

export type NarrationStatus = 'idle' | 'loading' | 'ready' | 'unavailable';

export interface Narration {
  status: NarrationStatus;
  text: string | null;
  // The move the text describes, e.g. "56 -> 35".
  move: string | null;
}

const DEBOUNCE_MS = 1_500;

const DRIVER_LABELS: Record<keyof ResilienceScore['components'], string> = {
  riskPressure: 'composite operational risk',
  occupancyPressure: 'berth occupancy',
  queuePressure: 'vessel queue length',
  disruptionPressure: 'active disruption events',
};

function dominantDriver(components: ResilienceScore['components']): string {
  const entries = Object.entries(components) as [keyof ResilienceScore['components'], number][];
  entries.sort((a, b) => b[1] - a[1]);
  const top = entries[0];
  return top ? DRIVER_LABELS[top[0]] : 'composite operational risk';
}

interface AdvisoryResponse {
  advisory: string | null;
  available: boolean;
}

// One-line AI narration of the last resilience move. Reactive only: it reads
// already-derived values after a debounce and never mutates scenario state,
// so it cannot recreate v1's stale-closure AI bug (hard constraint 1).
// Latest-wins request ids keep StrictMode double-mounts and rapid slider
// changes from interleaving responses.
export function useNarration(resilience: ResilienceScore, riskTotal: number): Narration {
  const [narration, setNarration] = useState<Narration>({ status: 'idle', text: null, move: null });
  const lastNarratedRef = useRef<number | null>(null);
  const requestIdRef = useRef(0);

  const total = resilience.total;
  const driver = dominantDriver(resilience.components);

  useEffect(() => {
    if (lastNarratedRef.current === null) {
      // First reading is the baseline; there is no "move" to narrate yet.
      lastNarratedRef.current = total;
      return;
    }
    const from = lastNarratedRef.current;
    if (from === total) return;

    const requestId = ++requestIdRef.current;
    const timer = window.setTimeout(() => {
      setNarration((current) => ({ ...current, status: 'loading' }));
      fetch('/api/advisory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'resilience_move', from, to: total, riskTotal, driver }),
      })
        .then((res) => (res.ok ? (res.json() as Promise<AdvisoryResponse>) : Promise.reject(new Error(String(res.status)))))
        .then((payload) => {
          if (requestId !== requestIdRef.current) return;
          lastNarratedRef.current = total;
          if (payload.available && payload.advisory) {
            setNarration({ status: 'ready', text: payload.advisory, move: `${from} -> ${total}` });
          } else {
            setNarration({ status: 'unavailable', text: null, move: null });
          }
        })
        .catch(() => {
          if (requestId !== requestIdRef.current) return;
          setNarration({ status: 'unavailable', text: null, move: null });
        });
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [total, riskTotal, driver]);

  return narration;
}
