import { useCallback, useMemo, useState } from 'react';
import { BUILT_IN_SCENARIOS, BASELINE_SCENARIO_NAME } from '../data/scenarios';
import {
  CUSTOM_SCENARIOS_KEY,
  DEFAULT_SIM,
  isSimActive,
  parseCustomScenarios,
  removeCustomScenario,
  scenarioFromDisruption,
  upsertCustomScenario,
} from '../domain/scenario';
import type { Disruption, Scenario, Sim } from '../domain/types';

function persistCustom(list: Scenario[]): void {
  try {
    localStorage.setItem(CUSTOM_SCENARIOS_KEY, JSON.stringify(list));
  } catch {
    // Storage unavailable -- custom scenarios stay in-memory for the session.
  }
}

// Owns the active scenario, the slider overrides layered on it, and the
// custom scenario list (persisted). Switching scenario clears the overrides
// so a new baseline never inherits stale slider state.
export function useScenario() {
  const [customScenarios, setCustomScenarios] = useState<Scenario[]>(() =>
    parseCustomScenarios(localStorage.getItem(CUSTOM_SCENARIOS_KEY)),
  );
  const [activeName, setActiveName] = useState<string>(BASELINE_SCENARIO_NAME);
  const [sim, setSim] = useState<Sim>(DEFAULT_SIM);

  const scenarios = useMemo(() => [...BUILT_IN_SCENARIOS, ...customScenarios], [customScenarios]);
  const fallback = BUILT_IN_SCENARIOS[0] as Scenario;
  const active = scenarios.find((s) => s.name === activeName) ?? fallback;

  const selectScenario = useCallback((name: string) => {
    setActiveName(name);
    setSim(DEFAULT_SIM);
  }, []);

  const updateSim = useCallback((patch: Partial<Sim>) => {
    setSim((current) => ({ ...current, ...patch }));
  }, []);

  const resetSim = useCallback(() => setSim(DEFAULT_SIM), []);

  const reset = useCallback(() => {
    setActiveName(BASELINE_SCENARIO_NAME);
    setSim(DEFAULT_SIM);
  }, []);

  const saveCustomScenario = useCallback((scenario: Scenario) => {
    setCustomScenarios((current) => {
      const next = upsertCustomScenario(current, scenario);
      persistCustom(next);
      return next;
    });
  }, []);

  const deleteCustomScenario = useCallback(
    (name: string) => {
      setCustomScenarios((current) => {
        const next = removeCustomScenario(current, name);
        persistCustom(next);
        return next;
      });
      if (name === activeName) {
        setActiveName(BASELINE_SCENARIO_NAME);
        setSim(DEFAULT_SIM);
      }
    },
    [activeName],
  );

  const loadDisruptionAsScenario = useCallback(
    (disruption: Disruption) => {
      const scenario = scenarioFromDisruption(disruption);
      saveCustomScenario(scenario);
      setActiveName(scenario.name);
      setSim(DEFAULT_SIM);
    },
    [saveCustomScenario],
  );

  return {
    scenarios,
    active,
    activeName,
    sim,
    simActive: isSimActive(sim),
    selectScenario,
    updateSim,
    resetSim,
    reset,
    saveCustomScenario,
    deleteCustomScenario,
    loadDisruptionAsScenario,
  };
}
