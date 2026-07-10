import { assertTransition } from './approvalGuard';
import type { ApprovalStatus, DataFreshness, InterventionDecision, ScenarioContext } from './types';

export const DECISIONS_KEY = 'portsentinel.decisions.v1';
export const DECISIONS_MAX = 200;

const STATUSES: readonly ApprovalStatus[] = ['proposed', 'under_review', 'approved', 'rejected', 'escalated'];

export function parseDecisions(raw: string | null): InterventionDecision[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is InterventionDecision =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as InterventionDecision).id === 'string' &&
        typeof (item as InterventionDecision).alertId === 'string' &&
        typeof (item as InterventionDecision).optionId === 'string' &&
        STATUSES.includes((item as InterventionDecision).status) &&
        typeof (item as InterventionDecision).decidedAt === 'string',
    );
  } catch {
    return [];
  }
}

export interface DecisionDraft {
  alertId: string;
  optionId: string;
  reviewer: string;
  rationale: string;
  evidence: string[];
  dataFreshness: DataFreshness[];
  aiConfidencePct: number | null;
  deterministicOutputs: Record<string, number | string>;
  scenarioContext?: ScenarioContext;
}

// Chip text for a record's scenario stamp: drills name their scenario,
// baseline records say Baseline, and pre-stamp records return null (no chip).
export function scenarioContextLabel(context: ScenarioContext | undefined): string | null {
  if (!context) return null;
  return context.live ? 'Baseline' : `Scenario: ${context.name}`;
}

// Every decision enters the lifecycle at 'proposed' (plan 4.6); there is no
// way to create one already approved.
export function createDecision(draft: DecisionDraft, now: Date): InterventionDecision {
  return {
    id: `D-${now.getTime()}-${draft.optionId}`,
    status: 'proposed',
    decidedAt: now.toISOString(),
    ...draft,
  };
}

export interface TransitionPatch {
  reviewer?: string;
  rationale?: string;
}

// Returns a new array with the decision advanced; throws on an unknown id or
// a transition the approval guard forbids.
export function transitionDecision(
  decisions: InterventionDecision[],
  id: string,
  to: ApprovalStatus,
  patch: TransitionPatch,
  now: Date,
): InterventionDecision[] {
  const current = decisions.find((d) => d.id === id);
  if (!current) throw new Error(`Unknown decision: ${id}`);
  assertTransition(current.status, to);
  return decisions.map((d) =>
    d.id === id
      ? {
          ...d,
          status: to,
          reviewer: patch.reviewer ?? d.reviewer,
          rationale: patch.rationale ?? d.rationale,
          decidedAt: now.toISOString(),
        }
      : d,
  );
}

export function appendDecision(
  decisions: InterventionDecision[],
  decision: InterventionDecision,
  max = DECISIONS_MAX,
): InterventionDecision[] {
  return [...decisions, decision].slice(-max);
}
