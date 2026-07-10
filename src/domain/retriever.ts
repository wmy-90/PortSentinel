import { KNOWLEDGE_BASE } from '../data/knowledgeBase';
import type { KBChunk, KBDomain } from './types';

// Lexical-hybrid retriever (RAG retrieval stage), ported from v1 with the
// calibration preserved: on-topic queries score ~14-27, off-corpus <6, weak
// threshold 6. BM25-style term scoring (IDF + length-normalised term
// frequency) with tag-token weighting, multi-word tag-phrase boosting, and a
// domain boost so each agent favours its own domain's documents.
// Deterministic, in-app, no network, no API key.

const K1 = 1.5;
const B = 0.75;
const TAG_TOKEN_WEIGHT = 3;
const TAG_PHRASE_BOOST = 4;
const DOMAIN_MATCH_MULT = 1.5;
const DOMAIN_MISS_MULT = 0.7;

// Retrieval below this top score means no strongly relevant source matched.
export const WEAK_RETRIEVAL_THRESHOLD = 6;

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'to', 'of', 'in', 'on', 'at', 'for',
  'is', 'are', 'was', 'were', 'be', 'been', 'we', 'i', 'you', 'it', 'this', 'that',
  'with', 'as', 'by', 'from', 'our', 'us', 'do', 'should', 'would', 'could', 'can',
  'will', 'what', 'how', 'why', 'when', 'which', 'about', 'into', 'now', 'them',
  'their', 'there', 'here', 'has', 'have', 'had', 'not', 'no', 'any', 'all',
]);

function tokenize(str: string): string[] {
  return str
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

interface IndexedDoc {
  chunk: KBChunk;
  tf: Record<string, number>;
  len: number;
  phraseTags: string[];
}

const INDEX = (() => {
  const docs: IndexedDoc[] = KNOWLEDGE_BASE.map((chunk) => {
    const bodyTokens = tokenize(`${chunk.text} ${chunk.title}`);
    const tagTokens = chunk.tags.flatMap(tokenize);
    const tf: Record<string, number> = {};
    for (const t of bodyTokens) tf[t] = (tf[t] ?? 0) + 1;
    for (const t of tagTokens) tf[t] = (tf[t] ?? 0) + TAG_TOKEN_WEIGHT;
    const len = bodyTokens.length + tagTokens.length * TAG_TOKEN_WEIGHT;
    const phraseTags = chunk.tags.filter((t) => t.includes(' ')).map((t) => t.toLowerCase());
    return { chunk, tf, len, phraseTags };
  });

  const N = docs.length;
  const df: Record<string, number> = {};
  for (const d of docs) for (const term of Object.keys(d.tf)) df[term] = (df[term] ?? 0) + 1;
  const avgLen = docs.reduce((s, d) => s + d.len, 0) / N;
  const idf: Record<string, number> = {};
  for (const [term, f] of Object.entries(df)) {
    idf[term] = Math.log(1 + (N - f + 0.5) / (f + 0.5));
  }

  return { docs, idf, avgLen };
})();

export interface RetrievedDoc extends KBChunk {
  score: number;
}

export interface RetrieveOptions {
  domains?: KBDomain[];
  k?: number;
}

export function retrieve(query: string, { domains = [], k = 4 }: RetrieveOptions = {}): RetrievedDoc[] {
  const qLower = query.toLowerCase();
  const qTokens = [...new Set(tokenize(query))];
  if (qTokens.length === 0) return [];

  const scored = INDEX.docs.map((d) => {
    let score = 0;
    for (const term of qTokens) {
      const f = d.tf[term];
      if (!f) continue;
      const idf = INDEX.idf[term] ?? 0;
      const norm = (f * (K1 + 1)) / (f + K1 * (1 - B + B * (d.len / INDEX.avgLen)));
      score += idf * norm;
    }
    for (const phrase of d.phraseTags) {
      if (qLower.includes(phrase)) score += TAG_PHRASE_BOOST;
    }
    if (domains.length > 0) {
      const match = d.chunk.domains.some((dm) => domains.includes(dm));
      score *= match ? DOMAIN_MATCH_MULT : DOMAIN_MISS_MULT;
    }
    return { d, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.d.chunk.id.localeCompare(b.d.chunk.id))
    .slice(0, k)
    .map(({ d, score }) => ({ ...d.chunk, score: Number(score.toFixed(3)) }));
}

export function isWeakRetrieval(docs: RetrievedDoc[]): boolean {
  return docs.reduce((max, d) => Math.max(max, d.score), 0) < WEAK_RETRIEVAL_THRESHOLD;
}
