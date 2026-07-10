# CLAUDE.md — PortSentinel v2

Production-grade TypeScript rebuild. Read `plan.md` (blueprint) and `progress.md` (tracker) before building. Execute one phase at a time; **stop at each phase gate and confirm with the user** before the next.

## Commands
- `npm run dev` — Vite UI + Express API shim together (the `/api` routes work locally; this is the whole point of v2's local-first setup)
- `npm test` — vitest unit tests
- `npm run eval` — retrieval eval harness; regenerates `EVALS.md`
- `npm run build` — strict TS production build

## Workflow
- Fully local until Phase 8. No GitHub, no Vercel, no push before P8.
- Update `progress.md` as you complete items; tick a box only after observing its gate (run it).
- v1 at `../PortSentinel` is **read-only reference** — port data/content and compare behavior; never modify it.

## Non-negotiables
- **No emoji** anywhere — UI, docs, commit messages, code comments. Enterprise ops tool.
- **Icons**: `lucide-react` only. No glyph characters or emoji as icons. Data-source provenance is a styled colored dot + text via one `<SourceTag>` component (`Live` / `Simulated` / `AI-generated` / `Computed`).
- **Never add an AI co-author trailer to commits.**
- Every panel handles loading / empty / error / stale states. No blank panels, no crashes when a feed is down.
- Dark mode on all UI. Charts use the validated palette (light `#2a78d6`/`#1baf7a`/`#eda100`, dark `#3987e5`/`#199e70`/`#c98500`, danger `#d03b3b`).
- Components stay lean; all non-trivial logic lives in `src/domain/*` as pure, typed, tested functions.

## Hard constraints (learned from v1 — do not relearn)
1. **Never fire an AI call in the same effect pass that mutates scenario/sim state** — stale closures corrupt the AI context (killed v1's auto-brief). Sequence async on promise resolution, never by watching state. Demo engine: `demoStep` state + `demoFiredRef` guard.
2. **Recharts and Leaflet ignore Tailwind `dark:`** — pass explicit hex per mode via a `darkMode` prop.
3. **`useAISStream` must tolerate React StrictMode double-mount** — cleanup that survives dev double-connect (v1 threw "send on CONNECTING").
4. **Tests and evals run under vitest, not raw node** — source uses extensionless ESM imports.
5. **Verify every new API and the tool-use/citations request/response shapes against official docs during the phase — never guess.** New sources: MPA OCEANS-X (`api/mpa.ts`), GDACS + NASA EONET (`api/disruptions.ts`), data.gov.sg NEA (in `api/weather.ts`).

## Verified facts (don't rederive)
- Risk gate cases: 81/High, 9/Low, 98/Critical (pin in tests).
- Terminal zones: lat 1.210–1.281, lon 103.612–103.657, 5 equal lat bands.
- Retriever calibration: on-topic 14–27, off-corpus <6, weak threshold 6.
- Triage router routes: `local` (0 AI calls), `quick` (1 Sonnet call), `full` (4 specialists + Commander).

## Working style
Simplicity and surgical diffs. Surface a genuine tradeoff or ambiguity and ask; otherwise pick the sensible default, state it, and proceed. Verify against the phase gate before ticking `progress.md`.
