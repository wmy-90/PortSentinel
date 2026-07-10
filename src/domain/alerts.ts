import type { RiskLevel, ScenarioContext } from './types';

export const ALERTS_MAX = 20;

export interface ThresholdAlert {
  id: string;
  level: RiskLevel;
  riskTotal: number;
  message: string;
  at: string;
  // Scenario active when the alert fired; toasts outlive scenario switches
  // (they are an event log), so the origin must stay attached.
  scenarioContext?: ScenarioContext;
}

const LEVEL_ORDER: Record<RiskLevel, number> = { Low: 0, Medium: 1, High: 2, Critical: 3 };

// An alert fires only when risk escalates INTO High or Critical (including
// the first evaluation). De-escalation and same-level moves stay silent.
export function thresholdAlert(
  prev: RiskLevel | null,
  next: RiskLevel,
  riskTotal: number,
  now: Date,
  scenarioContext?: ScenarioContext,
): ThresholdAlert | null {
  if (LEVEL_ORDER[next] < LEVEL_ORDER.High) return null;
  if (prev !== null && LEVEL_ORDER[next] <= LEVEL_ORDER[prev]) return null;
  return {
    id: `alert-${now.getTime()}-${next}`,
    level: next,
    riskTotal,
    message: `Composite risk entered ${next} (${riskTotal}/100). Review the intervention queue.`,
    at: now.toISOString(),
    ...(scenarioContext ? { scenarioContext } : {}),
  };
}

// Label shown on a toast whose origin scenario is no longer the active one,
// so a drill alert is never mistaken for a live signal after switching back.
export function alertOriginLabel(alert: ThresholdAlert, activeScenarioName: string): string | null {
  if (!alert.scenarioContext) return null;
  if (alert.scenarioContext.name === activeScenarioName) return null;
  return `from scenario: ${alert.scenarioContext.name}`;
}

export function appendAlert(alerts: ThresholdAlert[], alert: ThresholdAlert, max = ALERTS_MAX): ThresholdAlert[] {
  return [...alerts, alert].slice(-max);
}
