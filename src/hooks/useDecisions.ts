import { useCallback, useState } from 'react';
import {
  DECISIONS_KEY,
  appendDecision,
  createDecision,
  parseDecisions,
  transitionDecision,
} from '../domain/decisions';
import type { DecisionDraft, TransitionPatch } from '../domain/decisions';
import type { ApprovalStatus, InterventionDecision } from '../domain/types';

function persist(decisions: InterventionDecision[]): void {
  try {
    localStorage.setItem(DECISIONS_KEY, JSON.stringify(decisions));
  } catch {
    // Storage unavailable -- audit trail stays in-memory for the session.
  }
}

// Persisted intervention decision audit (plan 4.1, 9). Every record enters at
// 'proposed'; transitions are validated by the approval guard, so an invalid
// move throws rather than silently corrupting the audit trail.
export function useDecisions() {
  const [decisions, setDecisions] = useState<InterventionDecision[]>(() =>
    parseDecisions(localStorage.getItem(DECISIONS_KEY)),
  );

  const propose = useCallback((draft: DecisionDraft): InterventionDecision => {
    const decision = createDecision(draft, new Date());
    setDecisions((current) => {
      const next = appendDecision(current, decision);
      persist(next);
      return next;
    });
    return decision;
  }, []);

  const transition = useCallback((id: string, to: ApprovalStatus, patch: TransitionPatch = {}) => {
    setDecisions((current) => {
      const next = transitionDecision(current, id, to, patch, new Date());
      persist(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setDecisions([]);
    try {
      localStorage.removeItem(DECISIONS_KEY);
    } catch {
      // Storage unavailable -- nothing to clear.
    }
  }, []);

  return { decisions, propose, transition, clear };
}
