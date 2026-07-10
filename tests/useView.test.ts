import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEW, VIEW_IDS } from '../src/hooks/useView';

describe('view registry', () => {
  it('exposes exactly the six primary views in sidebar order', () => {
    expect(VIEW_IDS).toEqual([
      'overview',
      'vessel-operations',
      'monitoring',
      'interventions',
      'ai-advisor',
      'map',
    ]);
  });

  it('defaults to the overview view', () => {
    expect(DEFAULT_VIEW).toBe('overview');
  });
});
