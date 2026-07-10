import { describe, expect, it } from 'vitest';
import { calcCargoRiskScore } from '../../src/domain/cargoRiskScore';
import type { CargoProfile } from '../../src/domain/types';

const MEDICAL_REEFER: CargoProfile = {
  containers: 1800,
  reefers: 420,
  medicalContainers: 2,
  urgency: 'Critical',
  inventoryDependency: 'critical',
};

const DRY_BULK: CargoProfile = {
  containers: 1000,
  reefers: 0,
  medicalContainers: 0,
  urgency: 'Normal',
  inventoryDependency: 'none',
};

describe('calcCargoRiskScore', () => {
  it('scores a delayed medical and reefer load as High', () => {
    const r = calcCargoRiskScore({ profile: MEDICAL_REEFER, predictedDelayHours: 24 });
    expect(r.total).toBe(74);
    expect(r.level).toBe('High');
    expect(r.components.medicalScore).toBe(100);
    expect(r.components.reeferScore).toBe(93);
  });

  it('reaches Critical at full delay exposure', () => {
    const r = calcCargoRiskScore({ profile: MEDICAL_REEFER, predictedDelayHours: 48 });
    expect(r.total).toBe(98);
    expect(r.level).toBe('Critical');
    expect(r.exposure).toBe(1);
  });

  it('scores undelayed dry cargo as Low latent risk', () => {
    const r = calcCargoRiskScore({ profile: DRY_BULK, predictedDelayHours: 0 });
    expect(r.total).toBe(3);
    expect(r.level).toBe('Low');
    expect(r.exposure).toBe(0.5);
  });

  it('handles an empty load without dividing by zero', () => {
    const r = calcCargoRiskScore({
      profile: { ...DRY_BULK, containers: 0 },
      predictedDelayHours: 12,
    });
    expect(r.components.reeferScore).toBe(0);
    expect(Number.isFinite(r.total)).toBe(true);
  });

  it('increases monotonically with delay up to saturation', () => {
    const at = (h: number) => calcCargoRiskScore({ profile: MEDICAL_REEFER, predictedDelayHours: h }).total;
    expect(at(0)).toBeLessThan(at(24));
    expect(at(24)).toBeLessThan(at(48));
    expect(at(48)).toBe(at(96)); // exposure saturates at 48h
  });
});
