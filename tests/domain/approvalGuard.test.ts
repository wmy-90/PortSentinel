import { describe, expect, it } from 'vitest';
import { assertTransition, canTransition, isTerminal, nextStatuses } from '../../src/domain/approvalGuard';
import type { ApprovalStatus } from '../../src/domain/types';

const ALL: ApprovalStatus[] = ['proposed', 'under_review', 'approved', 'rejected', 'escalated'];

const ALLOWED = new Set([
  'proposed>under_review',
  'under_review>approved',
  'under_review>rejected',
  'under_review>escalated',
]);

describe('approval lifecycle guard', () => {
  it('permits exactly the four lifecycle transitions and nothing else', () => {
    for (const from of ALL) {
      for (const to of ALL) {
        expect(canTransition(from, to), `${from} -> ${to}`).toBe(ALLOWED.has(`${from}>${to}`));
      }
    }
  });

  it('exposes the reviewer choices from under_review', () => {
    expect(nextStatuses('under_review')).toEqual(['approved', 'rejected', 'escalated']);
    expect(nextStatuses('proposed')).toEqual(['under_review']);
  });

  it('treats approved, rejected, and escalated as terminal', () => {
    expect(isTerminal('approved')).toBe(true);
    expect(isTerminal('rejected')).toBe(true);
    expect(isTerminal('escalated')).toBe(true);
    expect(isTerminal('proposed')).toBe(false);
    expect(isTerminal('under_review')).toBe(false);
  });

  it('throws a descriptive error on an illegal transition', () => {
    expect(() => assertTransition('proposed', 'approved')).toThrow('proposed -> approved');
    expect(() => assertTransition('approved', 'under_review')).toThrow(Error);
    expect(() => assertTransition('under_review', 'approved')).not.toThrow();
  });
});
