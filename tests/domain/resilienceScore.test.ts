import { describe, expect, it } from 'vitest';
import { calcResilienceScore } from '../../src/domain/resilienceScore';

describe('calcResilienceScore', () => {
  it('scores a Typhoon Yagi style crisis as Strained', () => {
    const r = calcResilienceScore({
      riskTotal: 81,
      avgBerthOccupancyPct: 78.8,
      waitingCount: 7,
      activeDisruptions: 1,
    });
    expect(r.total).toBe(31);
    expect(r.level).toBe('Strained');
    expect(r.components).toEqual({
      riskPressure: 81,
      occupancyPressure: 78.8,
      queuePressure: 58,
      disruptionPressure: 25,
    });
  });

  it('scores calm operations as Robust', () => {
    const r = calcResilienceScore({
      riskTotal: 9,
      avgBerthOccupancyPct: 30,
      waitingCount: 1,
      activeDisruptions: 0,
    });
    expect(r.total).toBe(88);
    expect(r.level).toBe('Robust');
  });

  it('floors at zero under saturated pressure', () => {
    const r = calcResilienceScore({
      riskTotal: 100,
      avgBerthOccupancyPct: 100,
      waitingCount: 20,
      activeDisruptions: 10,
    });
    expect(r.total).toBe(0);
    expect(r.level).toBe('Critical');
    expect(r.components.queuePressure).toBe(100);
    expect(r.components.disruptionPressure).toBe(100);
  });

  it('decreases monotonically as the queue grows', () => {
    const at = (waitingCount: number) =>
      calcResilienceScore({ riskTotal: 40, avgBerthOccupancyPct: 60, waitingCount, activeDisruptions: 0 }).total;
    expect(at(0)).toBeGreaterThan(at(4));
    expect(at(4)).toBeGreaterThan(at(10));
  });
});
