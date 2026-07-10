import type { Route } from './types';

// Triage router (plan 6): every question is classified deterministically
// first; only genuinely ambiguous questions fall back to a Haiku call
// (server-side). Routes:
//   local -- answered from state, 0 AI calls
//   quick -- one Sonnet call, simple explanation
//   full  -- 4 tool-use specialists + Commander synthesis

export interface RouteDecision {
  route: Route;
  reason: string;
  method: 'rules' | 'fallback' | 'default';
}

const METRIC_TERMS = [
  'berth wait', 'waiting time', 'wait time', 'risk score', 'risk level', 'resilience',
  'occupancy', 'queue', 'vessels waiting', 'waiting vessels', 'yard', 'crane',
  'weather now', 'wind', 'wave', 'disruption', 'containers at risk', 'scenario',
  'vessels tracked', 'inventory days', 'coverage', 'equipment availability', 'reefer dwell',
  'ais feed', 'weather feed', 'disruption feed', 'feed online', 'feed status',
];

const LOOKUP_LEADS = [
  /^what(?:'s| is) (?:the |our )?(?:current |latest |live )?/,
  /^(?:show|list|display|give me) /,
  /^how many /,
  /^current /,
  /^is the .* (?:online|available|up|connected)/,
];

const DECIDE_TERMS = [
  'should we', 'should i', 'recommend', 'recommendation', 'best option', 'lowest-risk',
  'lowest risk', 'recovery plan', 'what should', 'decide', 'decision', 'compare options',
  'reroute or wait', 'wait or reroute', 'approve', 'escalate', 'mitigation', 'plan of action',
  'course of action', 'what do we do', 'intervention',
];

const WHAT_IF_PATTERN = /\b(?:what if|if\b.*\b(?:remains|stays|becomes|unavailable|closes|fails|drops|exceeds))/;

const EXPLAIN_TERMS = [
  'why', 'explain', 'how is', 'how does', 'how do', 'what does', 'meaning', 'definition',
  'calculated', 'computed', 'methodology', 'difference between', 'tell me about', 'what happened',
];

function includesAny(question: string, terms: string[]): string | null {
  for (const term of terms) {
    if (question.includes(term)) return term;
  }
  return null;
}

// Returns null when the rules cannot classify confidently -- the caller then
// uses the Haiku fallback (or defaults to 'quick' if that is unavailable).
export function classifyQuestion(raw: string): RouteDecision | null {
  const question = raw.trim().toLowerCase();
  if (question.length === 0) return { route: 'local', reason: 'empty question', method: 'rules' };

  // Decision questions win over lookups: "should we reroute given the berth
  // wait" needs the full pipeline even though it names a metric.
  const decideTerm = includesAny(question, DECIDE_TERMS);
  if (decideTerm) return { route: 'full', reason: `decision language ("${decideTerm}")`, method: 'rules' };
  if (WHAT_IF_PATTERN.test(question)) {
    return { route: 'full', reason: 'what-if consequence question', method: 'rules' };
  }

  const metricTerm = includesAny(question, METRIC_TERMS);
  if (metricTerm && LOOKUP_LEADS.some((lead) => lead.test(question))) {
    return { route: 'local', reason: `state lookup ("${metricTerm}")`, method: 'rules' };
  }

  const explainTerm = includesAny(question, EXPLAIN_TERMS);
  if (explainTerm) return { route: 'quick', reason: `explanation request ("${explainTerm}")`, method: 'rules' };

  if (metricTerm) {
    // Mentions a metric without decision or explanation framing: a lookup.
    return { route: 'local', reason: `metric mention ("${metricTerm}")`, method: 'rules' };
  }

  return null;
}
