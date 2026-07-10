import { useState } from 'react';

export const VIEW_IDS = [
  'overview',
  'vessel-operations',
  'monitoring',
  'interventions',
  'ai-advisor',
  'map',
] as const;

export type ViewId = (typeof VIEW_IDS)[number];

export const DEFAULT_VIEW: ViewId = 'overview';

export function useView() {
  const [view, setView] = useState<ViewId>(DEFAULT_VIEW);
  return { view, setView };
}
