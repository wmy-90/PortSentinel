import type { Route } from '../../domain/types';

// Route transparency (plan 6): every answer shows how it was produced.
const LABELS: Record<Route, string> = {
  local: 'answered from state -- 0 AI calls',
  quick: 'quick answer -- 1 AI call',
  full: 'full multi-agent analysis',
};

const CLASSES: Record<Route, string> = {
  local: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300',
  quick: 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-300',
  full: 'bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-300',
};

export default function RouteBadge({ route, method }: { route: Route; method?: string }) {
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${CLASSES[route]}`}
      title={method === 'fallback' ? 'Routed by Haiku triage fallback' : method === 'default' ? 'Triage unavailable; defaulted' : 'Routed by deterministic rules'}
    >
      {LABELS[route]}
      {method === 'fallback' ? ' (Haiku triage)' : ''}
    </span>
  );
}
