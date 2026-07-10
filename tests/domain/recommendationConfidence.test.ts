import { describe, expect, it } from 'vitest';
import { CONFIDENCE_BOUNDS, calcRecommendationConfidence } from '../../src/domain/recommendationConfidence';

describe('calcRecommendationConfidence', () => {
  it('rates clean inputs as High with the baseline score', () => {
    const c = calcRecommendationConfidence({ staleSources: 0, unavailableSources: 0, disagreements: 0, evidenceCount: 3 });
    expect(c.score).toBe(90);
    expect(c.level).toBe('High');
    expect(c.reasons).toEqual(['All inputs fresh and consistent']);
  });

  it('penalises a stale source but stays High', () => {
    const c = calcRecommendationConfidence({ staleSources: 1, unavailableSources: 0, disagreements: 0, evidenceCount: 2 });
    expect(c.score).toBe(75);
    expect(c.level).toBe('High');
  });

  it('drops to Medium with an unavailable source and a disagreement', () => {
    const c = calcRecommendationConfidence({ staleSources: 0, unavailableSources: 1, disagreements: 1, evidenceCount: 2 });
    expect(c.score).toBe(45);
    expect(c.level).toBe('Medium');
    expect(c.reasons).toHaveLength(2);
  });

  it('penalises missing evidence', () => {
    const c = calcRecommendationConfidence({ staleSources: 0, unavailableSources: 0, disagreements: 0, evidenceCount: 0 });
    expect(c.score).toBe(70);
    expect(c.reasons).toEqual(['No supporting evidence retrieved']);
  });

  it('clamps to the floor when everything is degraded', () => {
    const c = calcRecommendationConfidence({ staleSources: 2, unavailableSources: 2, disagreements: 2, evidenceCount: 0 });
    expect(c.score).toBe(CONFIDENCE_BOUNDS.MIN);
    expect(c.level).toBe('Low');
  });

  it('never reports certainty', () => {
    const c = calcRecommendationConfidence({ staleSources: 0, unavailableSources: 0, disagreements: 0, evidenceCount: 10 });
    expect(c.score).toBeLessThanOrEqual(CONFIDENCE_BOUNDS.MAX);
  });
});
