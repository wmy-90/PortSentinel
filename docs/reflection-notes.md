# Reflection-report source material

Captured during the build (P0-P8) as raw material for the written deliverable.
Everything below is verifiable against the code, `progress.md`, and `EVALS.md`.

## Architecture decisions and why

- **Typed domain core before any UI.** Every shape lives in `src/domain/types.ts`; all non-trivial logic is pure, typed, and unit-tested (229 tests). v1's ordering bugs came from deriving metrics in effects; v2 derives through one pure `deriveMetrics` function behind a bare `useMemo`.
- **One state provider, hooks per concern.** v1 held everything in a ~750-line component. v2 composes ten focused hooks once in `AppState`, so scenario, feeds, chat history, and the decision audit survive view switches.
- **Local-first API.** Handlers are written against Vercel's `(req, res)` shape but run under a small Express shim in development, so the full AI and data stack works offline from `npm run dev` with no deploy loop. The same files deploy to Vercel unchanged.
- **One AI endpoint.** Triage fallback, quick answers, specialists, and synthesis share `api/agents.ts` -- one place for prompts, tools, and SSE, versus v1's duplicated chat endpoint.
- **Deterministic first, AI second.** Risk, resilience, cost, optimizer, safety stock, intervention ranking, and confidence are all deterministic functions. The AI receives their outputs in its context and through tools; prompts forbid inventing figures, and the UI renders the deterministic values from the models, never from model text.
- **Triage router.** v1 fired five AI calls for every question. v2 classifies deterministically (rules tested against a labelled set), answers lookups from state with zero calls, and reserves the full pipeline for decision questions. Observed: a lookup produced no request to the AI endpoint at all; a full decision run cost 8 calls / ~26k tokens.
- **Retrieval quality is gated.** The BM25 retriever's calibration is pinned in tests and a 17-question golden set regenerates `EVALS.md` on demand (100 percent top-1, top-3, and weak-flag precision). Off-corpus questions lower confidence instead of producing fabricated answers.

## Operational flow (demo narrative)

Scripted scenario per the brief: severe Malacca Strait weather, crane productivity predicted to fall, Berth 03 out for two hours, three affected calls, medical + reefer cargo on MV Sealink Meridian, limited downstream coverage. The engine walks: conditions -> affected vessels/cargo -> deterministic berth + inventory impact -> data integrity check -> full advisor pipeline (options compared with quantified cost, delay, cargo risk; alternatives, trade-offs, evidence, uncertainty) -> planner records the decision -> audit. Two headless runs produced identical deterministic outputs (risk 75/100 High; wait S$18k / expedite S$68k / reroute S$98k) with zero console errors.

## Governance rationale

- Advisory-only is enforced in three layers: prompts (governance rules in every AI call), code (`approvalStatus` is set to `proposed` by the parser, never parsed from model output; `approvalGuard` throws on any transition outside `proposed -> under_review -> approved | rejected | escalated`), and UI (recommendations carry "advisory only" wording; the decision status section states no action is taken).
- Stale, unavailable, or conflicting data blocks silent approval: `dataFreshnessGuard` plus conflict flags produce a warning box and a disabled Approve until the planner explicitly acknowledges. Demonstrated live with network-blocked feeds and with the genuinely unavailable MPA subscription.
- The audit record captures who, what, why, on what evidence, at what data freshness, with which deterministic outputs -- the minimum needed to reconstruct a decision later.

## Limitations (state honestly in the report)

- Terminal operations, vessel schedules, and inventory are simulated datasets; public APIs do not expose internal Tuas data. Every such value is labelled Simulated and the AI context marks them.
- The MPA OCEANS-X feed is built and verified against the portal OpenAPI but returns not_authorized until the subscription is approved; the app degrades to AIS-only and surfaces the gap in every approval gate.
- AIS shows only cargo vessels (type 70-89) inside one bounding box, and aisstream.io allows one concurrent connection per key.
- The cost model uses documented planning assumptions, not live rates; the optimizer is exact only within those assumptions.
- Retrieval is lexical (BM25); questions phrased far from corpus vocabulary score near the weak threshold (documented borderline in EVALS.md).
- AI narrative text varies run to run; only the deterministic outputs are reproducible, which is why the UI separates them.
- Decisions and history persist in localStorage (per browser), not a shared server store.

## Implementation challenges worth writing about

- **Stale-closure AI bugs (v1's killer).** Solved structurally: send() reads state through a ref at call time; the demo engine sequences its AI call on promise resolution with an idempotency ref.
- **StrictMode double-mounting** for the WebSocket and polling feeds -- every effect owns its socket/flag locally.
- **Real feeds are messy.** GDACS duplicates event features (deduplicated server-side after a React key collision exposed it); the marine endpoint returns null wind (combined with the forecast endpoint); the disruptions feed can take >8 seconds (explicit loading states); AISStream silently sends nothing if the subscription field is spelled `Apikey`.
- **Charts and maps ignore Tailwind dark classes** -- explicit hex per mode from one validated palette module.
- **Model-output discipline.** The Commander occasionally skipped a section header or cited via the citations API instead of inline ids; fixed with a stricter prompt, a null-safe parser that renders an explicit "not provided" state, and cited-id extraction from both channels.
- **Bundle discipline.** Recharts and Leaflet pushed the initial bundle to ~785 kB; lazy-loading the two heavy views brought the main chunk back to ~300 kB.

## Assignment traceability (plan section 14) -- concrete examples

| Assessment area | Concrete evidence in the deployed build |
|---|---|
| Industry authenticity | Vessel call schedule with berth assignments and cargo profiles; berth conflict detection on the B03 outage; reefer/medical cold-chain dwell limit alert; reroute profiles for Port Klang, PTP, Batam, PPT in the knowledge base; safety-stock impact per linked SKU |
| Technical robustness | Typed domain core with 229 unit tests; every feed degrades to a labelled state (MPA not_authorized path observed live); deterministic models pinned by gate tests (risk 81/9/98); local dev parity with the deployed handlers |
| UI/UX | Resilience cockpit and KPI strip; vessel master-detail with inspector; eight monitoring small multiples with thresholds and trends; intervention queue with 14-field cards; full-bleed live map; global chat drawer; light/dark at 1024/1440 |
| Critical reflection | Human approval lifecycle enforced in code; stale/unavailable/conflicting warnings blocking silent approval; provenance tags on every value; weak-retrieval confidence reduction; audit history |
| Conversation demo | Scripted Berth 03 walkthrough with the fixed question routed to the full pipeline; identical deterministic outputs across runs |
| Reflection report | This file plus progress.md gate evidence and EVALS.md |
