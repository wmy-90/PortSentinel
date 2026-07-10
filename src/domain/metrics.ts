import { detectBerthConflicts } from './berthConflictDetector';
import { calcResilienceScore } from './resilienceScore';
import { calcRiskScore } from './riskScore';
import { resolveRiskInputs } from './scenario';
import { TERMINAL_IDS } from './types';
import { estimateWaitHours } from './vesselClassifier';
import type { BerthConflict } from './berthConflictDetector';
import type { ResilienceScore } from './resilienceScore';
import type { RiskInputs, RiskScore } from './riskScore';
import type {
  BerthStatus,
  Disruption,
  Metrics,
  Scenario,
  Sim,
  TerminalId,
  TerminalTelemetry,
  VesselCall,
  WeatherPoint,
} from './types';

export interface MetricsInputs {
  scenario: Scenario;
  sim: Sim;
  liveStrait: WeatherPoint | null;
  telemetry: TerminalTelemetry | null;
  disruptions: Disruption[];
  calls: VesselCall[];
  berths: BerthStatus[];
}

export interface DerivedMetrics {
  effectiveInputs: RiskInputs;
  risk: RiskScore;
  resilience: ResilienceScore;
  metrics: Metrics;
  berthConflicts: BerthConflict[];
  // Scenario data-conflict flag plus berth conflict details, in display order.
  conflictFlags: string[];
}

// Only events graded orange or red are operationally active for the
// resilience index; green and ungraded events are tracked but do not add
// disruption pressure.
export function countActiveDisruptions(disruptions: Disruption[]): number {
  return disruptions.filter((d) => d.severity === 'red' || d.severity === 'orange').length;
}

function averagePct(byTerminal: Record<TerminalId, number>): number {
  const sum = TERMINAL_IDS.reduce((acc, id) => acc + byTerminal[id], 0);
  return Math.round(sum / TERMINAL_IDS.length);
}

// The single derivation path from raw state to display metrics. Pure so the
// hook wrapper is a bare useMemo (v1 derived via effect+setState and hit
// ordering bugs -- plan section 4.1).
export function deriveMetrics(inputs: MetricsInputs): DerivedMetrics {
  const { scenario, sim, liveStrait, telemetry, disruptions, calls, berths } = inputs;

  const effectiveInputs = resolveRiskInputs(scenario, sim, liveStrait);
  const risk = calcRiskScore(effectiveInputs);

  const useTelemetry = scenario.liveMode === true && telemetry !== null;
  const berthOccupancyPct = useTelemetry ? telemetry.berthOccupancyPct : scenario.defaultBerthOccupancy;
  const avgBerthOccupancyPct = averagePct(berthOccupancyPct);
  const activeDisruptions = countActiveDisruptions(disruptions);

  // Baseline queue comes from the same telemetry function that drives the
  // vessel simulator's anchorage placement, so the map and this KPI always
  // agree. Risk inputs are deliberately not switched: effectiveInputs.
  // berthWait stays scenario/slider-resolved so risk scores stay reproducible.
  const waitingCount = useTelemetry ? telemetry.vesselQueueLength : scenario.defaultWaitingCount;
  const estimatedWaitHours = useTelemetry ? estimateWaitHours(waitingCount) : effectiveInputs.berthWait;

  const resilience = calcResilienceScore({
    riskTotal: risk.total,
    avgBerthOccupancyPct,
    waitingCount,
    activeDisruptions,
  });

  const berthConflicts = detectBerthConflicts(calls, berths);
  const conflictFlags = [
    ...(scenario.conflictFlag ? [scenario.conflictFlag] : []),
    ...berthConflicts.map((c) => c.detail),
  ];

  return {
    effectiveInputs,
    risk,
    resilience,
    metrics: {
      riskTotal: risk.total,
      riskLevel: risk.level,
      resilience: resilience.total,
      berthOccupancyPct,
      avgBerthOccupancyPct,
      waitingCount,
      estimatedWaitHours,
      activeDisruptions,
    },
    berthConflicts,
    conflictFlags,
  };
}
