import type { BerthStatus } from './types';
import type { ViewId } from '../hooks/useView';

// Scripted demonstration (plan 13). The fixture is exact: severe Malacca
// Strait weather, crane productivity predicted to fall, Berth 03 unavailable
// for two hours, three affected B03 calls with medical + reefer cargo on
// MV Sealink Meridian, and limited downstream inventory coverage. Do not
// improvise substitute numbers.

export const DEMO_QUESTION = 'If Berth 03 remains unavailable for two hours, what is the lowest-risk recovery plan?';

export const BERTH_OUTAGE_HOURS = 2;

// Overlay the two-hour Berth 03 outage on the simulated berth set. Pure and
// deterministic for a fixed start time; only B03 changes.
export function applyBerthOutage(berths: BerthStatus[], startedAt: Date): BerthStatus[] {
  const until = new Date(startedAt.getTime() + BERTH_OUTAGE_HOURS * 3_600_000).toISOString();
  return berths.map((berth) =>
    berth.id === 'B03'
      ? { ...berth, available: false, unavailableUntil: until, delayHours: BERTH_OUTAGE_HOURS }
      : berth,
  );
}

export type DemoAction = 'apply_scenario' | 'none' | 'ask_advisor' | 'await_planner';

export interface DemoStepDef {
  id: string;
  title: string;
  narration: string;
  view: ViewId;
  action: DemoAction;
  // Voiceover pacing hint for recording the demo video (plan: 7 steps in
  // about 3.5 minutes, leaving time for the map and monitoring views).
  timingHint?: string;
}

// Walkthrough order mirrors plan 13 exactly: identify affected vessels and
// cargo -> estimate berth and inventory impact -> data integrity check ->
// compare options / quantify / recommend via the advisor -> planner records
// the decision -> audit.
export const DEMO_STEPS: DemoStepDef[] = [
  {
    id: 'conditions',
    title: 'Initial conditions',
    narration:
      'Severe weather is developing near the Malacca Strait (wind 88 km/h, waves 4.2 m) and crane productivity is predicted to fall as gusts reach the quay. Berth 03 has just been declared unavailable for two hours. The scripted scenario is now active: composite risk and the resilience index recompute deterministically, and a risk toast fires as the threshold is crossed.',
    view: 'overview',
    action: 'apply_scenario',
    timingHint: 'About 30 s: read the KPI strip and the risk toast while the scenario settles.',
  },
  {
    id: 'vessels',
    title: 'Affected vessels and cargo',
    narration:
      'Three calls are assigned to Berth 03: MV Sealink Meridian, MV Pacific Trader, and MV Asian Horizon. The inspector focuses MV Sealink Meridian: 1,840 containers including 410 reefers and 12 medical containers, critical inventory dependency, and a predicted delay that now includes the port-wide congestion. All schedule and position data comes from the deterministic vessel simulation and is labelled Simulated.',
    view: 'vessel-operations',
    action: 'none',
    timingHint: 'About 30 s: open MV Sealink Meridian in the inspector while narrating the cargo profile.',
  },
  {
    id: 'impact',
    title: 'Berth and inventory impact',
    narration:
      'The intervention queue derives deterministic alerts: the Berth 03 conflict for MV Sealink Meridian, cold-chain exposure past the 8-hour un-powered reefer dwell limit, the composite risk breach, and the storm. Inventory impact comes from the safety-stock model: downstream coverage is limited, with the medical SKUs tightest. Use "Review impact" and "Compare options" on any card.',
    view: 'interventions',
    action: 'none',
    timingHint: 'About 35 s: expand "Compare options" on the cold-chain card for the cost table.',
  },
  {
    id: 'integrity',
    title: 'Data integrity check',
    narration:
      'Before any approval, the governance gate inspects the inputs. Every data source is a deterministic simulation, so freshness always reads fresh -- but this scenario carries a genuine data conflict: the storm track differs between the advisory and the strait wind observations. Opening a review surfaces that conflict warning, and the Approve action stays blocked until the planner explicitly acknowledges it.',
    view: 'interventions',
    action: 'none',
    timingHint: 'About 25 s: point at the conflict flag and the amber approval warning.',
  },
  {
    id: 'advisor',
    title: 'Ask the advisor',
    narration:
      `The scripted question -- "${DEMO_QUESTION}" -- routes to the full pipeline: four specialists analyse with live tool calls against the deterministic models, then the Commander synthesises the mandatory eight-part structure comparing waiting, reassignment, rerouting, and safety-stock action with quantified cost, delay, and cargo risk, alternatives, trade-offs, evidence, and uncertainty. The recommendation enters at PROPOSED; nothing is executed.`,
    view: 'ai-advisor',
    action: 'ask_advisor',
    timingHint: 'Pipeline takes 60-90 s: narrate the specialists and tool-call log over it, or cut and resume at the structured answer.',
  },
  {
    id: 'decision',
    title: 'Planner records the decision',
    narration:
      'The recommendation is advisory only. Record the human decision on the cold-chain card: start the review, read the data warnings, then approve with a rationale, reject, request an alternative, or escalate. The decision -- with reviewer, rationale, evidence, freshness, and the deterministic outputs -- is written to the audit history and survives refresh.',
    view: 'interventions',
    action: 'await_planner',
    timingHint: 'About 40 s: start the review, acknowledge the warning checkbox, approve with a short rationale.',
  },
  {
    id: 'complete',
    title: 'Demonstration complete',
    narration:
      'The full loop ran without leaving the scripted path: affected vessels and cargo identified, berth and inventory impact estimated, options compared with quantified cost, delay, and cargo risk, one intervention recommended with alternatives, trade-offs, evidence, and uncertainty, and the planner decision saved to the audit history. Stop the demo to release the Berth 03 outage overlay.',
    view: 'interventions',
    action: 'none',
    timingHint: 'About 15 s: show the audit entry, stop the demo, then spend the remaining time on Map and Monitoring.',
  },
];
