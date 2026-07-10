import type { DataFreshness } from '../domain/types';

// Feeds are no longer fetched: AppState synthesizes always-ready Feed values
// from the deterministic simulation (weather, disruptions, vessel movements).
// The shape is kept so freshness assessment and panel status handling stay
// unchanged.

export type FeedStatus = 'loading' | 'ready' | 'error';

export interface Feed<T> {
  status: FeedStatus;
  // Last successful payload; retained through later errors so panels can show
  // stale data with a warning instead of going blank.
  data: T | null;
  fetchedAt: string | null;
  refresh: () => void;
}

export function feedFreshness(source: string, feed: Feed<unknown>, staleAfterMinutes: number): DataFreshness {
  return {
    source,
    lastUpdated: feed.fetchedAt,
    staleAfterMinutes,
    available: feed.status === 'ready' || (feed.status === 'error' && feed.data !== null),
  };
}
