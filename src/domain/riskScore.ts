import type { CargoUrgency, RiskLevel, WeatherRisk } from './types';

export const RISK_CONFIG = {
  PORT: { maxWaitHours: 48, weight: 0.3 },
  WEATHER: { weight: 0.25 },
  INVENTORY: { maxDays: 10, weight: 0.25 },
  URGENCY: { weight: 0.2 },
  THRESHOLDS: { CRITICAL: 85, HIGH: 70, MEDIUM: 40 },
} as const;

export const WEATHER_SCORES: Record<WeatherRisk, number> = { Low: 20, Medium: 55, High: 90, Unknown: 50 };
const URGENCY_SCORES: Record<CargoUrgency, number> = { Normal: 20, High: 60, Critical: 100 };

export interface RiskInputs {
  berthWait: number;
  weatherRisk: WeatherRisk;
  inventoryDays: number;
  cargoUrgency: CargoUrgency;
}

export interface RiskScore {
  total: number;
  level: RiskLevel;
  portScore: number;
  weatherScore: number;
  invScore: number;
  urgencyScore: number;
}

export function riskLevelFor(total: number): RiskLevel {
  const { THRESHOLDS } = RISK_CONFIG;
  if (total >= THRESHOLDS.CRITICAL) return 'Critical';
  if (total >= THRESHOLDS.HIGH) return 'High';
  if (total >= THRESHOLDS.MEDIUM) return 'Medium';
  return 'Low';
}

export function calcRiskScore({ berthWait, weatherRisk, inventoryDays, cargoUrgency }: RiskInputs): RiskScore {
  const portScore = Math.min(100, Math.round((berthWait / RISK_CONFIG.PORT.maxWaitHours) * 100));
  const weatherScore = WEATHER_SCORES[weatherRisk];

  const invScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        ((RISK_CONFIG.INVENTORY.maxDays - inventoryDays) / (RISK_CONFIG.INVENTORY.maxDays - 1)) * 100,
      ),
    ),
  );

  const urgencyScore = URGENCY_SCORES[cargoUrgency];

  const total = Math.round(
    portScore * RISK_CONFIG.PORT.weight +
      weatherScore * RISK_CONFIG.WEATHER.weight +
      invScore * RISK_CONFIG.INVENTORY.weight +
      urgencyScore * RISK_CONFIG.URGENCY.weight,
  );

  return { total, level: riskLevelFor(total), portScore, weatherScore, invScore, urgencyScore };
}
