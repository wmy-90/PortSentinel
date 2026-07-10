import { describe, expect, it } from 'vitest';
import { RISK_CONFIG, calcRiskScore } from '../../src/domain/riskScore';

describe('calcRiskScore', () => {
  it('reproduces the Typhoon Yagi default inputs', () => {
    const r = calcRiskScore({ berthWait: 28, weatherRisk: 'High', inventoryDays: 2.3, cargoUrgency: 'Critical' });
    expect(r).toMatchObject({ total: 81, level: 'High', portScore: 58, weatherScore: 90, invScore: 86, urgencyScore: 100 });
  });

  it('floors at calm conditions', () => {
    const r = calcRiskScore({ berthWait: 0, weatherRisk: 'Low', inventoryDays: 10, cargoUrgency: 'Normal' });
    expect(r.total).toBe(9);
    expect(r.level).toBe('Low');
  });

  it('caps at 100 under worst-case inputs', () => {
    const r = calcRiskScore({ berthWait: 48, weatherRisk: 'High', inventoryDays: 1, cargoUrgency: 'Critical' });
    expect(r.total).toBe(98);
    expect(r.level).toBe('Critical');
  });

  it('keeps the level thresholds pinned', () => {
    const { THRESHOLDS } = RISK_CONFIG;
    expect(THRESHOLDS.CRITICAL).toBe(85);
    expect(THRESHOLDS.HIGH).toBe(70);
    expect(THRESHOLDS.MEDIUM).toBe(40);
  });

  it('scores unknown weather risk at 50', () => {
    const r = calcRiskScore({ berthWait: 12, weatherRisk: 'Unknown', inventoryDays: 5, cargoUrgency: 'Normal' });
    expect(r.weatherScore).toBe(50);
  });

  it('never exceeds 100 for the port component regardless of wait', () => {
    const r = calcRiskScore({ berthWait: 500, weatherRisk: 'High', inventoryDays: 0, cargoUrgency: 'Critical' });
    expect(r.portScore).toBe(100);
    expect(r.total).toBeLessThanOrEqual(100);
  });
});
