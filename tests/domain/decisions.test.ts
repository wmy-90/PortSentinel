import { describe, expect, it } from 'vitest';
import {
  appendDecision,
  createDecision,
  parseDecisions,
  scenarioContextLabel,
  transitionDecision,
} from '../../src/domain/decisions';
import type { DecisionDraft } from '../../src/domain/decisions';

const NOW = new Date('2026-07-05T04:00:00Z');
const LATER = new Date('2026-07-05T05:00:00Z');

const draft: DecisionDraft = {
  alertId: 'A-1',
  optionId: 'reassign-berth',
  reviewer: 'Duty Planner',
  rationale: 'Initial proposal',
  evidence: ['Berth 03 outage window', 'Cargo profile C-001'],
  dataFreshness: [],
  aiConfidencePct: 72,
  deterministicOutputs: { riskTotal: 81, resilience: 34 },
};

describe('createDecision', () => {
  it('always enters the lifecycle at proposed', () => {
    const decision = createDecision(draft, NOW);
    expect(decision.status).toBe('proposed');
    expect(decision.id).toBe(`D-${NOW.getTime()}-reassign-berth`);
    expect(decision.decidedAt).toBe(NOW.toISOString());
    expect(decision.evidence).toHaveLength(2);
  });
});

describe('transitionDecision', () => {
  it('walks the full lifecycle and records reviewer, rationale, and timestamp', () => {
    const proposed = createDecision(draft, NOW);
    const reviewed = transitionDecision([proposed], proposed.id, 'under_review', {}, NOW);
    const approved = transitionDecision(reviewed, proposed.id, 'approved', {
      reviewer: 'Ops Supervisor',
      rationale: 'Reassignment is lowest-risk given the reefer cargo',
    }, LATER);

    expect(approved[0]?.status).toBe('approved');
    expect(approved[0]?.reviewer).toBe('Ops Supervisor');
    expect(approved[0]?.rationale).toBe('Reassignment is lowest-risk given the reefer cargo');
    expect(approved[0]?.decidedAt).toBe(LATER.toISOString());
  });

  it('rejects transitions the approval guard forbids', () => {
    const proposed = createDecision(draft, NOW);
    expect(() => transitionDecision([proposed], proposed.id, 'approved', {}, NOW)).toThrow(/Invalid approval transition/);

    const approved = transitionDecision(
      transitionDecision([proposed], proposed.id, 'under_review', {}, NOW),
      proposed.id,
      'approved',
      {},
      NOW,
    );
    expect(() => transitionDecision(approved, proposed.id, 'rejected', {}, NOW)).toThrow(/Invalid approval transition/);
  });

  it('rejects unknown decision ids', () => {
    expect(() => transitionDecision([], 'D-missing', 'under_review', {}, NOW)).toThrow(/Unknown decision/);
  });
});

describe('decision persistence codec', () => {
  it('returns an empty list for null, garbage, and non-array payloads', () => {
    expect(parseDecisions(null)).toEqual([]);
    expect(parseDecisions('not json')).toEqual([]);
    expect(parseDecisions('{"a":1}')).toEqual([]);
  });

  it('round-trips a decision and filters malformed entries', () => {
    const decision = createDecision(draft, NOW);
    const parsed = parseDecisions(JSON.stringify([decision, { id: 'broken', status: 'launched' }]));
    expect(parsed).toEqual([decision]);
  });

  it('round-trips the scenario stamp and tolerates records without one', () => {
    const stamped = createDecision(
      { ...draft, scenarioContext: { name: 'Typhoon Yagi', live: false } },
      NOW,
    );
    const legacy = createDecision(draft, LATER);
    const parsed = parseDecisions(JSON.stringify([stamped, legacy]));
    expect(parsed[0]?.scenarioContext).toEqual({ name: 'Typhoon Yagi', live: false });
    expect(parsed[1]?.scenarioContext).toBeUndefined();
  });

  it('bounds the audit list', () => {
    let decisions = [createDecision(draft, NOW)];
    for (let i = 0; i < 4; i++) {
      decisions = appendDecision(decisions, createDecision(draft, new Date(NOW.getTime() + i + 1)), 3);
    }
    expect(decisions).toHaveLength(3);
  });
});

describe('scenarioContextLabel', () => {
  it('names drills, marks live records, and returns null for pre-stamp records', () => {
    expect(scenarioContextLabel({ name: 'Typhoon Yagi', live: false })).toBe('Scenario: Typhoon Yagi');
    expect(scenarioContextLabel({ name: 'Baseline Operations', live: true })).toBe('Baseline');
    expect(scenarioContextLabel(undefined)).toBeNull();
  });
});
