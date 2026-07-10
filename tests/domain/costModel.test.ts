import { describe, expect, it } from 'vitest';
import { COST_ASSUMPTIONS, estimateOptions, formatSGD } from '../../src/domain/costModel';
import type { CostModelInputs } from '../../src/domain/costModel';

const YAGI: CostModelInputs = {
  effectiveBerthWait: 28,
  effectiveWeatherRisk: 'High',
  inventoryDays: 2.3,
  rerouteCost: 'Medium',
  alternatePort: 'Port Klang',
};

describe('estimateOptions', () => {
  it('computes arrival days from berth wait, weather delay, and unload time', () => {
    const { wait, reroute, expedite } = estimateOptions(YAGI);
    expect(wait.arrivalDay).toBe(2.7); // 28/24 + 1.0 (High) + 0.5
    expect(reroute.arrivalDay).toBe(2); // 1.5 (Port Klang) + 0.5
    expect(expedite.arrivalDay).toBe(1);
  });

  it('flags stockout when arrival lands after inventory runs out', () => {
    const { wait, reroute } = estimateOptions(YAGI);
    expect(wait.viable).toBe(false);
    expect(wait.stockoutDays).toBeCloseTo(0.4, 1);
    expect(reroute.viable).toBe(true);
    expect(reroute.stockoutDays).toBe(0);
  });

  it('includes SLA penalty only for non-viable options', () => {
    const { wait, reroute } = estimateOptions(YAGI);
    expect(wait.breakdown.some((b) => b.label.includes('SLA'))).toBe(true);
    expect(reroute.breakdown.some((b) => b.label.includes('SLA'))).toBe(false);
  });

  it('prices reroute by the scenario cost level', () => {
    const low = estimateOptions({ ...YAGI, rerouteCost: 'Low' });
    const high = estimateOptions({ ...YAGI, rerouteCost: 'High' });
    expect(high.reroute.totalCost - low.reroute.totalCost).toBe(
      COST_ASSUMPTIONS.REROUTE_BASE_SGD.High - COST_ASSUMPTIONS.REROUTE_BASE_SGD.Low,
    );
  });

  it('falls back to the N/A transit time for unknown alternate ports', () => {
    const unknown = estimateOptions({ ...YAGI, alternatePort: 'Nowhere Port' });
    const na = estimateOptions({ ...YAGI, alternatePort: 'N/A' });
    expect(unknown.reroute.arrivalDay).toBe(na.reroute.arrivalDay);
  });

  it('everything is viable with ample inventory', () => {
    const calm = estimateOptions({
      effectiveBerthWait: 6,
      effectiveWeatherRisk: 'Low',
      inventoryDays: 10,
      rerouteCost: 'Low',
      alternatePort: 'N/A',
    });
    expect(calm.wait.viable).toBe(true);
    expect(calm.reroute.viable).toBe(true);
    expect(calm.expedite.viable).toBe(true);
  });
});

describe('formatSGD', () => {
  it('formats in thousands', () => {
    expect(formatSGD(106000)).toBe('S$106k');
    expect(formatSGD(8000)).toBe('S$8k');
  });
});
