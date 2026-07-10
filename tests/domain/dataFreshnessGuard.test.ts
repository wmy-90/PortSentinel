import { describe, expect, it } from 'vitest';
import { assessFreshness } from '../../src/domain/dataFreshnessGuard';
import type { DataFreshness } from '../../src/domain/types';

const NOW = Date.parse('2026-07-05T12:00:00Z');

function record(overrides: Partial<DataFreshness> & Pick<DataFreshness, 'source'>): DataFreshness {
  return {
    lastUpdated: '2026-07-05T11:50:00Z',
    staleAfterMinutes: 30,
    available: true,
    ...overrides,
  };
}

describe('assessFreshness', () => {
  it('passes fresh sources without warnings', () => {
    const report = assessFreshness([record({ source: 'AIS feed' })], NOW);
    expect(report.canApproveWithoutWarning).toBe(true);
    expect(report.statuses).toEqual([{ source: 'AIS feed', state: 'fresh', ageMinutes: 10 }]);
    expect(report.warnings).toEqual([]);
  });

  it('flags a source past its stale threshold', () => {
    const report = assessFreshness(
      [record({ source: 'Weather feed', lastUpdated: '2026-07-05T10:00:00Z', staleAfterMinutes: 60 })],
      NOW,
    );
    expect(report.canApproveWithoutWarning).toBe(false);
    expect(report.staleCount).toBe(1);
    expect(report.statuses[0]).toMatchObject({ state: 'stale', ageMinutes: 120 });
    expect(report.warnings[0]).toContain('120 minutes');
    expect(report.warnings[0]).toContain('threshold 60 minutes');
  });

  it('flags an unavailable source', () => {
    const report = assessFreshness([record({ source: 'MPA feed', available: false })], NOW);
    expect(report.canApproveWithoutWarning).toBe(false);
    expect(report.unavailableCount).toBe(1);
    expect(report.statuses[0]).toMatchObject({ state: 'unavailable', ageMinutes: null });
  });

  it('treats a missing timestamp as unavailable', () => {
    const report = assessFreshness([record({ source: 'News feed', lastUpdated: null })], NOW);
    expect(report.statuses[0]!.state).toBe('unavailable');
  });

  it('aggregates mixed sources into one gate decision', () => {
    const report = assessFreshness(
      [
        record({ source: 'AIS feed' }),
        record({ source: 'Weather feed', lastUpdated: '2026-07-05T09:00:00Z' }),
        record({ source: 'MPA feed', available: false }),
      ],
      NOW,
    );
    expect(report.canApproveWithoutWarning).toBe(false);
    expect(report.staleCount).toBe(1);
    expect(report.unavailableCount).toBe(1);
    expect(report.warnings).toHaveLength(2);
  });
});
