// Deterministic confidence rating for an AI recommendation, derived from the
// state of its inputs rather than model self-assessment. The score is capped
// at 95: decision support never presents a recommendation as certain.
export const CONFIDENCE_BASELINE = 90;
export const CONFIDENCE_PENALTIES = {
  STALE_SOURCE: 15,
  UNAVAILABLE_SOURCE: 25,
  DISAGREEMENT: 20,
  NO_EVIDENCE: 20,
} as const;
export const CONFIDENCE_BOUNDS = { MIN: 5, MAX: 95 } as const;

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export interface ConfidenceInputs {
  staleSources: number;
  unavailableSources: number;
  disagreements: number;
  evidenceCount: number;
}

export interface RecommendationConfidence {
  score: number;
  level: ConfidenceLevel;
  reasons: string[];
}

export function confidenceLevelFor(score: number): ConfidenceLevel {
  if (score >= 70) return 'High';
  if (score >= 40) return 'Medium';
  return 'Low';
}

export function calcRecommendationConfidence({
  staleSources,
  unavailableSources,
  disagreements,
  evidenceCount,
}: ConfidenceInputs): RecommendationConfidence {
  const reasons: string[] = [];
  let score = CONFIDENCE_BASELINE;

  if (staleSources > 0) {
    score -= staleSources * CONFIDENCE_PENALTIES.STALE_SOURCE;
    reasons.push(`${staleSources} data source${staleSources > 1 ? 's are' : ' is'} stale`);
  }
  if (unavailableSources > 0) {
    score -= unavailableSources * CONFIDENCE_PENALTIES.UNAVAILABLE_SOURCE;
    reasons.push(`${unavailableSources} data source${unavailableSources > 1 ? 's are' : ' is'} unavailable`);
  }
  if (disagreements > 0) {
    score -= disagreements * CONFIDENCE_PENALTIES.DISAGREEMENT;
    reasons.push(`${disagreements} conflicting signal${disagreements > 1 ? 's' : ''} between sources`);
  }
  if (evidenceCount === 0) {
    score -= CONFIDENCE_PENALTIES.NO_EVIDENCE;
    reasons.push('No supporting evidence retrieved');
  }

  score = Math.max(CONFIDENCE_BOUNDS.MIN, Math.min(CONFIDENCE_BOUNDS.MAX, score));

  if (reasons.length === 0) {
    reasons.push('All inputs fresh and consistent');
  }

  return { score, level: confidenceLevelFor(score), reasons };
}
