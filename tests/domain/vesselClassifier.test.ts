import { describe, expect, it } from 'vitest';
import {
  calcBerthOccupancy,
  calcWaitMetrics,
  classifyVessel,
  isCargoVessel,
} from '../../src/domain/vesselClassifier';

describe('classifyVessel', () => {
  it('classifies a stationary vessel inside T3 as berthed', () => {
    expect(classifyVessel(1.245, 103.63, 0.2)).toEqual({ location: 'T3', status: 'berthed' });
  });

  it('classifies a moving vessel inside a terminal zone as manoeuvring', () => {
    expect(classifyVessel(1.245, 103.63, 3.0)).toEqual({ location: 'T3', status: 'manoeuvring' });
  });

  it('classifies a slow vessel in the western anchorage as waiting', () => {
    expect(classifyVessel(1.2, 103.5, 0.3)).toEqual({ location: 'anchorage', status: 'waiting' });
  });

  it('treats a fast vessel crossing the anchorage as transiting, unless anchored by nav status', () => {
    expect(classifyVessel(1.2, 103.5, 8.0)).toEqual({ location: 'transit', status: 'transiting' });
    expect(classifyVessel(1.2, 103.5, 8.0, 1)).toEqual({ location: 'anchorage', status: 'waiting' });
  });

  it('classifies open water as transiting', () => {
    expect(classifyVessel(1.4, 103.8, 12)).toEqual({ location: 'transit', status: 'transiting' });
  });
});

describe('isCargoVessel', () => {
  it('accepts cargo and tanker type codes, rejects tugs', () => {
    expect(isCargoVessel(70)).toBe(true);
    expect(isCargoVessel(89)).toBe(true);
    expect(isCargoVessel(52)).toBe(false);
  });
});

describe('derived berth metrics', () => {
  it('computes occupancy from berthed vessels only', () => {
    const vessels = [
      { status: 'berthed', location: 'T1' },
      { status: 'berthed', location: 'T1' },
      { status: 'manoeuvring', location: 'T1' },
      { status: 'berthed', location: 'T5' },
    ] as const;
    const occ = calcBerthOccupancy([...vessels]);
    expect(occ.T1).toBe(50); // 2 of capacity 4
    expect(occ.T5).toBe(25); // 1 of capacity 4
    expect(occ.T3).toBe(0);
  });

  it('applies the congestion multiplier above 6 waiting vessels', () => {
    const waiting = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ status: 'waiting' as const, name: `V${i}` }));
    expect(calcWaitMetrics(waiting(4)).estimatedWaitHours).toBe(14); // 4 x 3.5
    expect(calcWaitMetrics(waiting(7)).estimatedWaitHours).toBe(42); // 7 x 3.5 x 1.7
  });
});
