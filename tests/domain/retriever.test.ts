import { describe, expect, it } from 'vitest';
import { KNOWLEDGE_BASE } from '../../src/data/knowledgeBase';
import { WEAK_RETRIEVAL_THRESHOLD, isWeakRetrieval, retrieve } from '../../src/domain/retriever';

describe('knowledge base', () => {
  it('carries the 42-chunk corpus with unique ids and valid domains', () => {
    expect(KNOWLEDGE_BASE).toHaveLength(42);
    expect(new Set(KNOWLEDGE_BASE.map((c) => c.id)).size).toBe(42);
    const domains = new Set(['port', 'maritime', 'inventory', 'cost', 'commander']);
    for (const chunk of KNOWLEDGE_BASE) {
      expect(chunk.domains.length).toBeGreaterThan(0);
      for (const d of chunk.domains) expect(domains.has(d), `${chunk.id}: ${d}`).toBe(true);
      expect(chunk.text.length).toBeGreaterThan(50);
    }
  });
});

describe('retriever calibration (pinned from v1)', () => {
  it('scores on-topic queries in the calibrated 14-27 band', () => {
    const hits = retrieve('should we reroute to port klang', { domains: ['maritime'] });
    expect(hits[0]?.id).toBe('REROUTE-PB-02');
    expect(hits[0]?.score).toBeGreaterThanOrEqual(14);
    expect(hits[0]?.score).toBeLessThanOrEqual(27);
  });

  it('scores off-corpus queries under the weak threshold', () => {
    const hits = retrieve('what is the best chicken rice recipe in singapore');
    const top = hits.reduce((m, d) => Math.max(m, d.score), 0);
    expect(top).toBeLessThan(WEAK_RETRIEVAL_THRESHOLD);
    expect(isWeakRetrieval(hits)).toBe(true);
  });

  it('boosts documents matching the requested domain', () => {
    const withDomain = retrieve('escalation threshold', { domains: ['commander'] });
    const without = retrieve('escalation threshold');
    expect(withDomain[0]?.id).toBe('ESC-SOP-01');
    expect((withDomain[0]?.score ?? 0)).toBeGreaterThan(without[0]?.score ?? 0);
  });

  it('respects k and returns ranked results', () => {
    const hits = retrieve('reefer cold chain temperature', { domains: ['inventory'], k: 2 });
    expect(hits).toHaveLength(2);
    expect(hits[0]?.score ?? 0).toBeGreaterThanOrEqual(hits[1]?.score ?? 0);
  });

  it('returns empty for stopword-only queries', () => {
    expect(retrieve('what is the and of')).toEqual([]);
  });
});
