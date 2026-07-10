// Deterministic 0-100 port resilience index. Higher is better.
// Weighted inverse of four pressure components, each normalised to 0-100:
//   RISK        0.50  -- composite risk score (riskScore.ts)
//   OCCUPANCY   0.20  -- average berth occupancy percentage
//   QUEUE       0.15  -- waiting vessels, saturating at QUEUE_SATURATION_VESSELS
//   DISRUPTIONS 0.15  -- active disruption events, saturating at DISRUPTION_SATURATION
export const RESILIENCE_WEIGHTS = {
  RISK: 0.5,
  OCCUPANCY: 0.2,
  QUEUE: 0.15,
  DISRUPTIONS: 0.15,
} as const;

export const QUEUE_SATURATION_VESSELS = 12;
export const DISRUPTION_SATURATION = 4;

export type ResilienceLevel = 'Robust' | 'Stable' | 'Strained' | 'Critical';

export const RESILIENCE_THRESHOLDS = { ROBUST: 75, STABLE: 50, STRAINED: 25 } as const;

export interface ResilienceInputs {
  riskTotal: number;
  avgBerthOccupancyPct: number;
  waitingCount: number;
  activeDisruptions: number;
}

export interface ResilienceScore {
  total: number;
  level: ResilienceLevel;
  components: {
    riskPressure: number;
    occupancyPressure: number;
    queuePressure: number;
    disruptionPressure: number;
  };
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, n));
}

export function resilienceLevelFor(total: number): ResilienceLevel {
  if (total >= RESILIENCE_THRESHOLDS.ROBUST) return 'Robust';
  if (total >= RESILIENCE_THRESHOLDS.STABLE) return 'Stable';
  if (total >= RESILIENCE_THRESHOLDS.STRAINED) return 'Strained';
  return 'Critical';
}

export function calcResilienceScore({
  riskTotal,
  avgBerthOccupancyPct,
  waitingCount,
  activeDisruptions,
}: ResilienceInputs): ResilienceScore {
  const riskPressure = clamp100(riskTotal);
  const occupancyPressure = clamp100(avgBerthOccupancyPct);
  const queuePressure = clamp100(Math.round((waitingCount / QUEUE_SATURATION_VESSELS) * 100));
  const disruptionPressure = clamp100(Math.round((activeDisruptions / DISRUPTION_SATURATION) * 100));

  const total = Math.round(
    clamp100(
      100 -
        (riskPressure * RESILIENCE_WEIGHTS.RISK +
          occupancyPressure * RESILIENCE_WEIGHTS.OCCUPANCY +
          queuePressure * RESILIENCE_WEIGHTS.QUEUE +
          disruptionPressure * RESILIENCE_WEIGHTS.DISRUPTIONS),
    ),
  );

  return {
    total,
    level: resilienceLevelFor(total),
    components: { riskPressure, occupancyPressure, queuePressure, disruptionPressure },
  };
}
