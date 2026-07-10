import type { ApprovalStatus } from './types';

// The only lifecycle the system permits (plan 4.6):
//   proposed -> under_review -> approved | rejected | escalated
// approved, rejected, and escalated are terminal.
export const APPROVAL_TRANSITIONS: Record<ApprovalStatus, readonly ApprovalStatus[]> = {
  proposed: ['under_review'],
  under_review: ['approved', 'rejected', 'escalated'],
  approved: [],
  rejected: [],
  escalated: [],
};

export function nextStatuses(from: ApprovalStatus): readonly ApprovalStatus[] {
  return APPROVAL_TRANSITIONS[from];
}

export function canTransition(from: ApprovalStatus, to: ApprovalStatus): boolean {
  return APPROVAL_TRANSITIONS[from].includes(to);
}

export function isTerminal(status: ApprovalStatus): boolean {
  return APPROVAL_TRANSITIONS[status].length === 0;
}

export function assertTransition(from: ApprovalStatus, to: ApprovalStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid approval transition: ${from} -> ${to}`);
  }
}
