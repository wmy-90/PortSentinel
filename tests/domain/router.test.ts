import { describe, expect, it } from 'vitest';
import { classifyQuestion } from '../../src/domain/router';

// Labelled question set (plan 6): lookup -> local, explain -> quick,
// decide -> full; genuinely ambiguous questions return null for the
// Haiku fallback.
const LABELLED: { question: string; route: 'local' | 'quick' | 'full' | null }[] = [
  // Lookups -- answered from state with zero AI calls.
  { question: "What's the berth wait?", route: 'local' },
  { question: 'What is the current risk score?', route: 'local' },
  { question: 'Show berth occupancy', route: 'local' },
  { question: 'How many vessels waiting at anchorage?', route: 'local' },
  { question: 'current resilience', route: 'local' },
  { question: 'List waiting vessels', route: 'local' },
  { question: 'Is the AIS feed online?', route: 'local' },
  // Explanations -- one quick call.
  { question: 'Why is the risk score high?', route: 'quick' },
  { question: 'How is the resilience index calculated?', route: 'quick' },
  { question: 'Explain the difference between demurrage and detention', route: 'quick' },
  { question: 'What does GDP mean for pharma cargo?', route: 'quick' },
  { question: 'What happened during the T3 crane failure?', route: 'quick' },
  // Decisions -- full multi-agent pipeline.
  { question: 'Should we reroute to Port Klang or wait?', route: 'full' },
  { question: 'If Berth 03 remains unavailable for two hours, what is the lowest-risk recovery plan?', route: 'full' },
  { question: 'Recommend the best option for the delayed reefer cargo', route: 'full' },
  { question: 'What should we do about the typhoon?', route: 'full' },
  { question: 'Compare options for MV Sealink Meridian', route: 'full' },
  { question: 'What if the berth wait exceeds 30 hours?', route: 'full' },
  // Ambiguous -- deterministic rules abstain; Haiku fallback decides.
  { question: 'Tuas', route: null },
  { question: 'Interesting day out there', route: null },
];

describe('triage router deterministic rules', () => {
  for (const { question, route } of LABELLED) {
    it(`routes "${question}" -> ${route ?? 'fallback'}`, () => {
      const decision = classifyQuestion(question);
      if (route === null) {
        expect(decision).toBeNull();
      } else {
        expect(decision?.route).toBe(route);
        expect(decision?.method).toBe('rules');
      }
    });
  }
});
