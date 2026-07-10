import { ClipboardCheck } from 'lucide-react';
import SourceTag from '../SourceTag';
import type { AgentSections } from '../../domain/types';

// The mandatory visible 8-part structure for decision-oriented responses
// (plan 7.5). AI-generated interpretation is labelled per section; the
// decision status is set by code, never parsed from model output.
const PARTS: { title: string; render: (s: AgentSections) => string }[] = [
  { title: '1. Situation', render: (s) => s.situation },
  { title: '2. Operational impact', render: (s) => s.operationalImpact },
  { title: '3. Recommended intervention', render: (s) => s.recommendedIntervention },
  { title: '4. Alternative options', render: (s) => s.alternativeOptions },
  { title: '5. Trade-offs', render: (s) => s.tradeOffs },
  { title: '6. Inventory and safety-stock impact', render: (s) => s.inventoryImpact },
  {
    title: '7. Confidence and evidence',
    render: (s) =>
      [s.confidence, s.evidence, s.dataLimitations ? `Data limitations: ${s.dataLimitations}` : '']
        .filter(Boolean)
        .join('\n\n'),
  },
];

export default function DecisionStructure({
  sections,
  disagreement,
}: {
  sections: AgentSections;
  disagreement: string | null;
}) {
  return (
    <div className="space-y-2.5">
      {disagreement && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
          {disagreement}
        </p>
      )}
      {PARTS.map(({ title, render }) => {
        const body = render(sections);
        return (
          <div key={title}>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</p>
              <SourceTag variant="ai" />
            </div>
            <p className="mt-0.5 whitespace-pre-wrap text-sm">
              {body || <span className="text-slate-400 dark:text-slate-500">Not provided by the model.</span>}
            </p>
          </div>
        );
      })}
      <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800/60">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">8. Decision status</p>
        <p className="mt-1 flex items-center gap-1.5 text-sm">
          <ClipboardCheck className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs font-medium uppercase dark:bg-slate-700">
            Proposed
          </span>
          advisory only -- no action is taken until a planner records a decision in the Interventions view.
        </p>
      </div>
    </div>
  );
}
