import type { DataFreshness } from './types';

export type FreshnessState = 'fresh' | 'stale' | 'unavailable';

export interface SourceFreshness {
  source: string;
  state: FreshnessState;
  ageMinutes: number | null;
}

export interface FreshnessReport {
  canApproveWithoutWarning: boolean;
  statuses: SourceFreshness[];
  staleCount: number;
  unavailableCount: number;
  warnings: string[];
}

// Classifies each data source and decides whether an approval flow must show
// a warning first (plan 4.6: stale, unavailable, or conflicting data blocks
// silent approval). `now` is injectable for deterministic tests.
export function assessFreshness(records: DataFreshness[], now: number | Date = Date.now()): FreshnessReport {
  const nowMs = typeof now === 'number' ? now : now.getTime();
  const statuses: SourceFreshness[] = [];
  const warnings: string[] = [];

  for (const record of records) {
    const updatedMs = record.lastUpdated ? Date.parse(record.lastUpdated) : Number.NaN;

    if (!record.available || Number.isNaN(updatedMs)) {
      statuses.push({ source: record.source, state: 'unavailable', ageMinutes: null });
      warnings.push(`${record.source} is unavailable; its values cannot be verified.`);
      continue;
    }

    const ageMinutes = Math.max(0, Math.round((nowMs - updatedMs) / 60_000));
    if (ageMinutes > record.staleAfterMinutes) {
      statuses.push({ source: record.source, state: 'stale', ageMinutes });
      warnings.push(
        `${record.source} is stale: last updated ${ageMinutes} minutes ago (threshold ${record.staleAfterMinutes} minutes).`,
      );
    } else {
      statuses.push({ source: record.source, state: 'fresh', ageMinutes });
    }
  }

  const staleCount = statuses.filter((s) => s.state === 'stale').length;
  const unavailableCount = statuses.filter((s) => s.state === 'unavailable').length;

  return {
    canApproveWithoutWarning: staleCount === 0 && unavailableCount === 0,
    statuses,
    staleCount,
    unavailableCount,
    warnings,
  };
}
