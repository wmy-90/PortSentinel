import { useCallback, useRef, useState } from 'react';
import { DEMO_SCENARIO_NAME } from '../data/scenarios';
import { DEMO_QUESTION, DEMO_STEPS } from '../domain/demoScript';
import type { DemoStepDef } from '../domain/demoScript';
import type { ViewId } from './useView';

export interface DemoEngineDeps {
  selectScenario: (name: string) => void;
  resetSim: () => void;
  setView: (view: ViewId) => void;
  setBerthOutage: (active: boolean) => void;
  sendQuestion: (question: string) => Promise<void>;
}

// Promise-driven scripted demo (plan 13; hard constraint 1). The AI call is
// sequenced on promise resolution -- never by watching state -- and the
// demoFiredRef guard makes the advisor step idempotent, so re-entering the
// step (or a StrictMode re-render) can never fire a second pipeline run.
// demoStep is the single source of progression state.
export function useDemoEngine(deps: DemoEngineDeps) {
  const [active, setActive] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const demoFiredRef = useRef(false);
  const depsRef = useRef(deps);
  depsRef.current = deps;

  const runStep = useCallback(async (index: number) => {
    const step = DEMO_STEPS[index];
    if (!step) return;
    const current = depsRef.current;
    current.setView(step.view);
    if (step.action === 'apply_scenario') {
      current.selectScenario(DEMO_SCENARIO_NAME);
      current.resetSim();
      current.setBerthOutage(true);
    } else if (step.action === 'ask_advisor' && !demoFiredRef.current) {
      demoFiredRef.current = true;
      setBusy(true);
      try {
        await current.sendQuestion(DEMO_QUESTION);
      } finally {
        setBusy(false);
      }
    }
  }, []);

  const start = useCallback(() => {
    demoFiredRef.current = false;
    setActive(true);
    setDemoStep(0);
    void runStep(0);
  }, [runStep]);

  const next = useCallback(() => {
    if (busy) return;
    setDemoStep((current) => {
      const target = Math.min(current + 1, DEMO_STEPS.length - 1);
      if (target !== current) void runStep(target);
      return target;
    });
  }, [busy, runStep]);

  const stop = useCallback(() => {
    setActive(false);
    setDemoStep(0);
    setBusy(false);
    demoFiredRef.current = false;
    depsRef.current.setBerthOutage(false);
  }, []);

  const step: DemoStepDef | null = active ? (DEMO_STEPS[demoStep] ?? null) : null;

  return {
    active,
    busy,
    stepIndex: demoStep,
    stepCount: DEMO_STEPS.length,
    step,
    isLastStep: demoStep === DEMO_STEPS.length - 1,
    // The Vessel Operations view preselects the demo vessel from step 2 on.
    focusCallId: active && demoStep >= 1 ? 'C-001' : null,
    start,
    next,
    stop,
  };
}
