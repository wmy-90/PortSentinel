import { useCallback, useEffect, useRef, useState } from 'react';
import { appendAlert, thresholdAlert } from '../domain/alerts';
import type { ThresholdAlert } from '../domain/alerts';
import type { RiskLevel, ScenarioContext } from '../domain/types';

// Watches the composite risk level and raises a toast when it escalates into
// High or Critical. Purely reactive to already-derived state; never triggers
// AI calls (hard constraint 1).
export function useAlerts(riskLevel: RiskLevel, riskTotal: number, scenarioContext?: ScenarioContext) {
  const [alerts, setAlerts] = useState<ThresholdAlert[]>([]);
  const prevLevelRef = useRef<RiskLevel | null>(null);
  const scenarioContextRef = useRef(scenarioContext);
  scenarioContextRef.current = scenarioContext;

  useEffect(() => {
    const alert = thresholdAlert(prevLevelRef.current, riskLevel, riskTotal, new Date(), scenarioContextRef.current);
    prevLevelRef.current = riskLevel;
    if (alert) setAlerts((current) => appendAlert(current, alert));
  }, [riskLevel, riskTotal]);

  const dismiss = useCallback((id: string) => {
    setAlerts((current) => current.filter((a) => a.id !== id));
  }, []);

  const clear = useCallback(() => setAlerts([]), []);

  return { alerts, dismiss, clear };
}
