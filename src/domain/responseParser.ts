import type { AgentSections } from './types';

// Parses the Commander synthesis into the mandatory 8-part structure
// (plan 7.5). Null-safe throughout: a missing section yields an empty string
// rather than a crash (v1's escalation parser lesson), and the renderer shows
// an explicit "not provided" state. approvalStatus is never parsed from model
// output -- every recommendation enters the lifecycle at 'proposed' by code.

export const SECTION_HEADERS = [
  '[SITUATION]',
  '[OPERATIONAL IMPACT]',
  '[RECOMMENDED INTERVENTION]',
  '[ALTERNATIVE OPTIONS]',
  '[TRADE-OFFS]',
  '[INVENTORY IMPACT]',
  '[CONFIDENCE]',
  '[EVIDENCE]',
  '[DATA LIMITATIONS]',
] as const;

type SectionKey = keyof Omit<AgentSections, 'approvalStatus'>;

const HEADER_TO_KEY: Record<(typeof SECTION_HEADERS)[number], SectionKey> = {
  '[SITUATION]': 'situation',
  '[OPERATIONAL IMPACT]': 'operationalImpact',
  '[RECOMMENDED INTERVENTION]': 'recommendedIntervention',
  '[ALTERNATIVE OPTIONS]': 'alternativeOptions',
  '[TRADE-OFFS]': 'tradeOffs',
  '[INVENTORY IMPACT]': 'inventoryImpact',
  '[CONFIDENCE]': 'confidence',
  '[EVIDENCE]': 'evidence',
  '[DATA LIMITATIONS]': 'dataLimitations',
};

export function parseAgentSections(text: string): AgentSections {
  const found = SECTION_HEADERS.map((header) => ({ header, index: text.indexOf(header) }))
    .filter((h) => h.index !== -1)
    .sort((a, b) => a.index - b.index);

  const sections: AgentSections = {
    situation: '',
    operationalImpact: '',
    recommendedIntervention: '',
    alternativeOptions: '',
    tradeOffs: '',
    inventoryImpact: '',
    confidence: '',
    evidence: '',
    dataLimitations: '',
    approvalStatus: 'proposed',
  };

  for (let i = 0; i < found.length; i++) {
    const current = found[i];
    if (!current) continue;
    const start = current.index + current.header.length;
    const end = found[i + 1]?.index ?? text.length;
    sections[HEADER_TO_KEY[current.header]] = text.slice(start, end).trim();
  }

  return sections;
}

export function isDecisionStructured(sections: AgentSections): boolean {
  return sections.situation.length > 0 && sections.recommendedIntervention.length > 0;
}

// Confidence label from the [CONFIDENCE] section body; null-safe.
export function parsedConfidenceLevel(sections: AgentSections): 'High' | 'Medium' | 'Low' | null {
  const match = /\b(High|Medium|Low)\b/.exec(sections.confidence);
  return (match?.[1] as 'High' | 'Medium' | 'Low' | undefined) ?? null;
}
