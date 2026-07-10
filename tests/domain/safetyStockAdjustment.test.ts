import { describe, expect, it } from 'vitest';
import { calcSafetyStockAdjustment } from '../../src/domain/safetyStockAdjustment';
import type { SafetyStockInputs } from '../../src/domain/safetyStockAdjustment';

const BASE: SafetyStockInputs = {
  sku: 'SKU-12',
  predictedDelayDays: 5,
  currentInventoryUnits: 600,
  avgDailyDemandUnits: 200,
  incomingCargoUnits: 1400,
  cargoPriority: 'Critical',
  existingSafetyStockDays: 0,
  serviceLevel: 0.95,
};

describe('calcSafetyStockAdjustment', () => {
  it('quantifies the coverage gap for a delayed critical shipment', () => {
    const r = calcSafetyStockAdjustment(BASE);
    expect(r.daysOfCoverRemaining).toBe(3); // 600 units / 200 per day
    expect(r.expectedStockoutInDays).toBe(3);
    expect(r.additionalCoverageDays).toBe(3); // 2-day gap + 1-day Critical buffer
    expect(r.recommendedSafetyStockUnits).toBe(990); // ceil(3 * 200 * 1.65)
    expect(r.affectedSkus).toEqual(['SKU-12']);
    expect(r.postArrivalCoverageDays).toBe(7);
    expect(r.assumptions.length).toBeGreaterThan(0);
  });

  it('reports no stockout when coverage outlasts the delay', () => {
    const r = calcSafetyStockAdjustment({ ...BASE, predictedDelayDays: 2 });
    expect(r.expectedStockoutInDays).toBeNull();
    expect(r.additionalCoverageDays).toBe(0);
    expect(r.recommendedSafetyStockUnits).toBe(0);
    expect(r.affectedSkus).toEqual([]);
  });

  it('counts existing safety stock toward coverage', () => {
    const r = calcSafetyStockAdjustment({ ...BASE, existingSafetyStockDays: 2 });
    expect(r.daysOfCoverRemaining).toBe(5);
    expect(r.expectedStockoutInDays).toBeNull(); // 5 days of cover meets a 5-day delay
  });

  it('scales the buffer with the service level', () => {
    const low = calcSafetyStockAdjustment({ ...BASE, serviceLevel: 0.9 });
    const high = calcSafetyStockAdjustment({ ...BASE, serviceLevel: 0.99 });
    expect(low.recommendedSafetyStockUnits).toBe(768); // ceil(3 * 200 * 1.28)
    expect(high.recommendedSafetyStockUnits).toBe(1398); // ceil(3 * 200 * 2.33)
  });

  it('rejects a non-positive demand rate', () => {
    expect(() => calcSafetyStockAdjustment({ ...BASE, avgDailyDemandUnits: 0 })).toThrow(RangeError);
  });
});
