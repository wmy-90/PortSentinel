// Citation hygiene for model output (ported from v1). Drops any [SOURCE-ID]
// marker the model emitted that was not in the retrieved set, guarding
// against citations of documents we never supplied. Section headers like
// [SITUATION] do not match the SOURCE-ID pattern and are untouched.

export function stripInvalidCitations(text: string, validIds: Set<string>): string {
  return text
    .replace(/\[([A-Z]+-[A-Z0-9-]+)\]/g, (full, id: string) => (validIds.has(id) ? full : ''))
    .replace(/ {2,}/g, ' ');
}

// Normalized shape for the verified citations returned by the Anthropic
// citations API on the synthesis call.
export interface VerifiedCitation {
  documentTitle: string;
  citedText: string;
}

export function extractCitedIds(text: string, validIds: Set<string>): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(/\[([A-Z]+-[A-Z0-9-]+)\]/g)) {
    const id = match[1];
    if (id && validIds.has(id)) found.add(id);
  }
  return [...found];
}
