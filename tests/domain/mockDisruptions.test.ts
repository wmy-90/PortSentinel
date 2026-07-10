import { describe, expect, it } from 'vitest';
import { getMockDisruptionsResult } from '../../api/_lib/mockDisruptions';
import { MOCK_DISRUPTIONS } from '../../src/data/mockDisruptions';
import { countActiveDisruptions } from '../../src/domain/metrics';

describe('mock disruptions fixture', () => {
  it('contains exactly one active (orange) event so the disruption pressure baseline is stable', () => {
    expect(countActiveDisruptions(MOCK_DISRUPTIONS)).toBe(1);
    expect(MOCK_DISRUPTIONS.filter((d) => d.severity === 'red')).toHaveLength(0);
  });

  it('keeps every event within the Singapore / Malacca Strait region', () => {
    for (const d of MOCK_DISRUPTIONS) {
      expect(d.lat).toBeGreaterThanOrEqual(-1);
      expect(d.lat).toBeLessThanOrEqual(6);
      expect(d.lon).toBeGreaterThanOrEqual(95);
      expect(d.lon).toBeLessThanOrEqual(106);
    }
  });

  it('has unique ids and the Simulated source on every event', () => {
    const ids = new Set(MOCK_DISRUPTIONS.map((d) => d.id));
    expect(ids.size).toBe(MOCK_DISRUPTIONS.length);
    expect(MOCK_DISRUPTIONS.every((d) => d.source === 'Simulated')).toBe(true);
  });

  it('carries a storm-category event so Load as scenario yields the weather preset', () => {
    const squall = MOCK_DISRUPTIONS.find((d) => d.id === 'SIM-001');
    expect(squall?.category).toMatch(/storm/);
    expect(squall?.severity).toBe('orange');
  });

  it('reports matching counts through the agents tool result', () => {
    const result = getMockDisruptionsResult();
    expect(result.trackedCount).toBe(MOCK_DISRUPTIONS.length);
    expect(result.activeCount).toBe(1);
  });
});
