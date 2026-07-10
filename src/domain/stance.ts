// Recommendation-stance detection for specialist outputs (ported from v1).
// Primary signal is an explicit "STANCE: X" line the specialist prompt
// requires; the keyword scorer is the fallback for free-form text. Used to
// surface visible disagreement between agents before synthesis.

export type Stance = 'wait' | 'reroute' | 'expedite';

const REROUTE_TERMS = ['reroute', 'rerouting', 'divert', 'diversion', 'alternate port', 'port klang', 'tanjung pelepas', 'pasir panjang', 'batam'];
const WAIT_TERMS = ['wait', 'waiting is', 'hold position', 'remain at', 'stay the course', 'berth as scheduled', 'no immediate action', 'monitor'];
const EXPEDITE_TERMS = ['expedite', 'expediting', 'priority berth', 'air freight', 'emergency replenishment'];

function countHits(text: string, terms: string[]): number {
  const lower = text.toLowerCase();
  return terms.reduce((n, term) => n + (lower.includes(term) ? 1 : 0), 0);
}

export function detectStance(text: string | null | undefined): Stance | null {
  if (!text) return null;

  const explicit = /STANCE:\s*(WAIT|REROUTE|EXPEDITE|NONE)/i.exec(text);
  if (explicit) {
    const value = (explicit[1] ?? '').toLowerCase();
    return value === 'none' ? null : (value as Stance);
  }

  const scores: Record<Stance, number> = {
    reroute: countHits(text, REROUTE_TERMS),
    wait: countHits(text, WAIT_TERMS),
    expedite: countHits(text, EXPEDITE_TERMS),
  };
  const ranked = (Object.entries(scores) as [Stance, number][]).sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  if (!top || !second) return null;
  // Require a margin of >= 2 hits so incidental mentions don't register.
  if (top[1] - second[1] >= 2) return top[0];
  return null;
}

export const SPECIALIST_NAMES: Record<string, string> = {
  portOps: 'Port Operations',
  maritime: 'Maritime Risk',
  inventory: 'Inventory',
  costService: 'Cost-Service',
};

// Human-readable divergence description, or null when stances align or are
// unclear. The Commander prompt handles reconciliation; this only makes the
// divergence visible in the UI.
export function detectDisagreement(agentTexts: Record<string, string | null>): string | null {
  const stances: Record<string, Stance> = {};
  for (const [key, text] of Object.entries(agentTexts)) {
    const s = detectStance(text);
    if (s) stances[key] = s;
  }
  const byStance = new Map<Stance, string[]>();
  for (const [agent, stance] of Object.entries(stances)) {
    byStance.set(stance, [...(byStance.get(stance) ?? []), agent]);
  }
  if (byStance.size < 2) return null;

  const parts = [...byStance.entries()].map(
    ([stance, agents]) =>
      `${agents.map((a) => SPECIALIST_NAMES[a] ?? a).join(' + ')} lean${agents.length === 1 ? 's' : ''} toward ${stance}`,
  );
  return `Specialists diverge: ${parts.join('; ')}`;
}
