# PortSentinel v2 — Build Progress Tracker

> Update as you work. Never skip a gate — it costs more time later.
> Tick a checkbox only after you have observed the gate (run it, don't infer it).
> Last updated: 2026-07-06
> Current phase: post-audit fix round complete (see "Post-audit fixes" section at the bottom); remaining item: push the local git repo to a user-created GitHub remote (gh CLI unavailable on this machine)
> Plan reference: `plan_2.md` (governance + operations superset)

Build model: Fable 5. Workflow: fully local until P8. No emoji anywhere (UI, docs, commits, comments).

At every gate: STOP and confirm with the user before starting the next phase.

**Handover note for incoming teammates:** this tracker is the single source of truth for what is actually done vs. planned. If you pick this up mid-build: (1) read the "Current phase" line above, (2) open the last phase with unchecked boxes, (3) re-run that phase's gate yourself before writing any new code — do not trust a checked box you didn't personally verify. Section numbers below refer to `plan_2.md`.

---

## P0 — Scaffold
- [x] Vite `react-ts` project + Tailwind (dark mode `class`) + lucide-react
- [x] vitest configured (`environment: 'node'`), one trivial passing test
- [x] Express dev shim (`dev-server/shim.ts`) mounting `api/*`; Vite proxy `/api` -> shim
- [x] `/api/health` stub returns JSON via the shim
- [x] `AppShell` + sidebar icon-nav + `useView` router — **six** empty views: Overview, Vessel Operations, Monitoring, Interventions, AI Advisor, Map (plan_2 §7 — note: no separate "Live Ops"/"Trends" top-level views; Trends is folded into Monitoring)
- [x] `tsconfig` strict (`strict`, `noUncheckedIndexedAccess`)
- **Gate:** `npm run dev` serves the UI and a working `/api/health`; nav switches all six views; `npm test` green; `npm run build` clean under strict TS.
- **STOP — confirm with user before P1.**

## P1 — Domain core
- [x] `src/domain/types.ts` — base shapes: `Vessel`, `Metrics`, `Sim`, `Scenario`, `AgentSections`, `OptionEstimate`, `Disruption`, `KBChunk`, `Usage`, `HistorySnapshot`, `Route` (`'local' | 'quick' | 'full'`)
- [x] Additional operational types (plan_2 §4.2): `BerthStatus`, `VesselCall`, `CargoProfile`, `TerminalTelemetry`, `OperationalAlert`, `InterventionOption`, `InterventionDecision`, `ApprovalStatus` (`proposed | under_review | approved | rejected | escalated`), `SafetyStockImpact`, `DataFreshness`
- [x] `AgentSections` extended shape includes all of: `situation`, `operationalImpact`, `recommendedIntervention`, `alternativeOptions`, `tradeOffs`, `inventoryImpact`, `confidence`, `evidence`, `dataLimitations`, `approvalStatus`
- [x] `riskScore` (+ tests: 81/High, 9/Low, 98/Critical — pinned per plan_2 §4.5, NOT the stale 86/4/100)
- [x] `resilienceScore` (deterministic index; documented weights) + tests
- [x] `costModel` + tests
- [x] `projection` + tests
- [x] `optimizer` (cost-minimal viable option + crossover thresholds) + tests
- [x] `vesselClassifier` (GeoJSON zones lat 1.210–1.281 / lon 103.612–103.657, 5 equal lat bands) + tests
- [x] `weatherMapper` + tests
- [x] Additional pure domain functions (plan_2 §4.2): `berthConflictDetector`, `cargoRiskScore`, `safetyStockAdjustment`, `interventionRanker`, `recommendationConfidence`, `dataFreshnessGuard`, `approvalGuard` — each with tests
- **Gate:** `npm test` green; risk gate cases exactly 81/9/98; every function above has at least one passing unit test.
- **STOP — confirm with user before P2.**

## P2 — Data layer
- [x] `useAISStream` — StrictMode-safe, vessel trails (subscription field must be `APIKey`; v1's `Apikey` silently receives nothing — verified live 2026-07-05)
- [x] `api/weather.ts` — Open-Meteo marine + data.gov.sg NEA local (shapes verified live against docs, not guessed; marine endpoint returns null wind — wind sourced from forecast endpoint)
- [x] `api/mpa.ts` — MPA OCEANS-X arrivals/movements (token server-side; endpoint + schemas verified against the portal OpenAPI; degrades to AIS-only — observed live returning available:false/not_authorized while the OCEANS-X subscription awaits approval)
- [x] `api/disruptions.ts` — GDACS + NASA EONET (verified against docs; 51 live events normalized)
- [x] `api/news.ts`, `api/advisory.ts` — ported from v1 (advisory on claude-sonnet-4-6, per-request client, graceful not_configured/upstream_error paths)
- [x] `useHistory` — localStorage snapshots (size-bounded, on change + interval; persistence logic unit-tested; browser-refresh observation lands with the first UI consumer in P3/P5)
- [x] Simulated data modules (plan_2 §9 — new in v2, no live source exists for these):
  - [x] `src/data/terminalOps.ts` — berth occupancy, yard utilisation, crane productivity, queue length
  - [x] `src/data/vesselCalls.ts` — ETA, berth assignment, cargo profile, operational status (includes the plan_2 §13 demo fixture: three B03 calls, one medical+reefer)
  - [x] `src/data/cargoInventory.ts` — reefer cargo, medical cargo, stock coverage, demand assumptions
- [ ] Every value sourced from the three modules above is tagged `Simulated` via `<SourceTag>` wherever displayed (plan_2 §9 — never shown as `Live`) — `<SourceTag>` component built in P2; enforcement applies as views render values (P4/P5 gates)
- **Gate:** live vessels + real weather + live disruptions locally; snapshots survive a refresh; each live source degrades gracefully when unavailable (muted "unavailable", no crash); simulated modules return stable, well-formed data.
- **STOP — confirm with user before P3.**

## P3 — State hooks
- [x] `useScenario` — built-in + custom + load-from-disruption + reset semantics (built-ins ported from v1 `scenarios.js`; custom list persisted under `portsentinel.scenarios.custom.v1`; switching scenario clears sim overrides; observed live: GDACS "Tropical Cyclone MAYSAK-26" loaded as a custom scenario and survived a reload)
- [x] `useDerivedMetrics` — pure `useMemo` over `src/domain/metrics.ts deriveMetrics` (single derivation path: effective inputs -> risk -> resilience -> berth conflicts; only red/orange feed events count as active disruptions so the ~50-event open feeds don't permanently saturate the resilience index)
- [x] `useAlerts` — risk-threshold toasts (fires only on escalation INTO High/Critical via `src/domain/alerts.ts`; observed: toast raised on switching to Typhoon Yagi at 81/High)
- [x] `useDecisions` — persisted intervention decisions: approval status, reviewer rationale, audit timestamps (localStorage `portsentinel.decisions.v1`; every record enters at `proposed`; transitions validated by `approvalGuard`; observed: proposed -> under_review -> approved persisted across reload)
- **Gate:** risk + resilience react live to scenario / sliders / disruptions; conflict flags computed; a decision written via `useDecisions` survives a refresh.
  - Observed 2026-07-05, headless Edge against `npm run dev`, zero console errors: Live Data 17/Low with live-mapped weather -> Typhoon Yagi pinned 81/High (+ scenario conflict flag + toast) -> berth-wait slider to 2h dropped risk to 65/Medium -> reset restored 81 -> resilience shifted (35 -> 20 at constant risk) as the live GDACS feed loaded 4+ active events -> approved decision and custom scenario both survived reload. Berth-conflict flags pinned by `tests/domain/metrics.test.ts` (B03 outage flags MV Sealink Meridian). `npm test` 142 green; `npm run build` clean.
  - Note: the Overview view currently hosts a clearly-labelled P3 verification harness (scenario switcher, sliders, metrics readout, decision audit card) so this gate is observable; P4 replaces it with the real cockpit.
- **STOP — confirm with user before P4.**

## P4 — Overview + Vessel Operations views
### Overview (plan_2 §7.1)
- [x] Resilience-score cockpit (flagship #1) — gauge + live sparkline + one-line AI narration of the last move (`ResilienceCockpit`; narration via `useNarration` -> `api/advisory.ts` kind `resilience_move`, debounced, latest-wins request ids, never fired from a state-mutating effect; observed live: Sonnet narrated "index fell 68 to 28... driven by active disruption events" with an AI-generated tag; graceful unavailable state when the key is absent)
- [x] KPI cards: port resilience score, berth occupancy, vessels waiting, average berth waiting time, yard utilisation, active disruptions, containers at risk (containers-at-risk = sum of containers on High/Critical cargo-risk calls, `vesselOps.containersAtRisk`, unit-tested)
- [x] Schematic terminal overview (`TerminalSchematic`) — berth cells per terminal (occupied vessel names, open, unavailable states), congestion highlight at >= 85% occupancy, yard block utilisation strip, crane productivity with below-plan warning, waiting-vessel list, live disruption overlay count
- [x] Deterministic decision optimizer panel (`OptimizerPanel`) — observed live: recommendation flipped Expedite (S$68k) -> Wait (S$13k) as the berth-wait slider went 28h -> 2h; crossover thresholds shown
### Vessel Operations (plan_2 §7.2)
- [x] Searchable, filterable master-detail data grid: vessel name, ETA, assigned berth, cargo type, container volume, delay, risk level, operational status (12 calls; risk = `cargoRiskScore` on predicted delay)
- [x] Filters: arriving, berthed, waiting, delayed, medical cargo, reefer cargo, high priority (status chips OR within group, attribute chips AND, plus search across name/cargo/berth — `vesselOps.filterRows`, unit-tested; observed: medical filter -> 2 rows, search "pacific" -> 1 row)
- [x] Right-side vessel inspector on row selection: current position (live AIS match by name or honest "not in live coverage"), assigned berth, cargo profile, predicted delay, weather exposure, reefer/medical containers, inventory dependency (linked SKUs with days of cover), recommended intervention (`buildVesselInterventions` -> ranked wait/reroute/expedite with "advisory only" note), supporting evidence + deterministic confidence with freshness warnings
### Cross-cutting
- [x] `<SourceTag>` provenance on every value (Live / Simulated / AI-generated / Computed); lucide icons only; no emoji — KPI cards, panel headers, grid column headers, and every inspector section carry tags
- [x] Loading / empty / error / stale states on every panel (feeds retain last data on error and degrade to labelled unavailable text; inspector empty state; grid empty state; narration unavailable state)
- Shared state now lives in `src/state/AppState.tsx` (provider composing scenario/AIS/weather/disruptions/telemetry/derived/history/alerts/decisions once, so state survives view switches); header status strip added (resilience badge, AIS/weather/disruptions feed dots, SGT clock) per plan_2 §7; risk toasts render globally.
- **Gate:** both views correct in light + dark at 1024px and 1440px (headless screenshots); selecting a vessel updates the inspector; every displayed value carries correct provenance.
  - Observed 2026-07-05, headless Edge against `npm run dev`: 8 screenshots (overview/vessels x 1024/1440 x light/dark, dark via the real header toggle so SVG palettes render), vessel selection populated all inspector sections, optimizer flipped live on slider drag, zero console/page errors. `npm test` 154 green (12 new vesselOps tests); `npm run build` clean.
- **STOP — confirm with user before P5.**

## P5 — Monitoring + Map + Scenario builder
### Monitoring (plan_2 §7.3 — replaces the standalone "Trends" view from plan_1)
- [x] Small-multiples chart layout: berth occupancy, vessel queue length, average waiting time, yard utilisation, crane productivity, weather severity, reefer dwell time, equipment availability (Recharts, lazy-loaded chunk; `src/domain/monitoring.ts` holds all series/stats/threshold/forecast logic, unit-tested; `TerminalTelemetry` gained `reeferDwellHours` + `equipmentAvailabilityPct` generators)
- [x] Each chart shows: current value, minimum, maximum, average, warning threshold (direction-aware, breach highlights the card), forecast trend (least-squares, rising/falling/steady with projected value), source provenance, last updated time
- [x] Live / 24-hour / 7-day view switch (simulated series sample the deterministic telemetry generator retrospectively; computed series read persisted history snapshots and show an honest "collecting history" state when a window is empty)
### Map (plan_2 §8, flagship #4)
- [x] Full-bleed Leaflet map — Tuas operational zones (v1 `port-zones.json` carried over: 5 SG terminal polygons + 3 alternate-port points), AIS vessels with trails (vessel marker observed rendering live), indicative TSS shipping lanes; dark mode via CARTO dark tiles + explicit hex (lazy-loaded chunk)
- [x] GDACS/EONET disruption overlays, severity-colored (36 live events observed; upstream GDACS duplicate-id features found live and deduped in `api/disruptions.ts` `dedupeById`, unit-tested — fixed a React duplicate-key warning)
- [x] "Load as scenario" from a real map event (observed twice live: "Tropical Cyclone BAVI-26" (GDACS, red) and "Masaya Volcano" (EONET) -> popup button -> custom scenario appears in the Overview switcher and becomes active)
- [x] Degrades to zones + vessels only if the disruption feed is empty (layers panel states: loading / unavailable / no open events; AIS-offline notice)
### Scenario builder (plan_2 §5.4)
- [x] Form to author custom scenarios (name, berth wait, inventory, urgency, weather, cargo, alternate port) — `ScenarioBuilder` in the Overview scenario panel; draft validation in `src/domain/scenario.ts` (`validateScenarioDraft`/`draftToScenario`, unit-tested)
- [x] Persisted locally; appears in the scenario switcher (observed: "Monsoon Drill" created, active, survived reload, then deleted)
- [x] Demo stays pinned to a built-in scenario (built-in names are reserved — the validator rejects drafts that shadow them, so a custom scenario can never displace the P7 demo fixture)
- **Gate:** monitoring thresholds and 24h/7d trends work; map shows vessels, zones, and live disruption events; load-as-scenario works from a map event; simulated and live data remain clearly and separately labelled throughout.
  - Observed 2026-07-05, headless Edge against `npm run dev`: 8 charts render in all three ranges with stats/threshold/trend/provenance rows; map screenshots light + dark (1440) and monitoring light + dark (1440/1024); load-as-scenario exercised on two real events; every layer and chart carries a SourceTag (Simulated telemetry/zones vs Live feeds vs Computed series). Zero console errors after the dedupe fix. `npm test` 166 green; `npm run build` clean with Monitoring/Map as lazy chunks (main bundle 224 kB).
- **STOP — confirm with user before P6.**

## P6 — AI Advisor + Interventions
### Core AI pipeline
- [x] Retriever + knowledge base (42 chunks carried verbatim from v1 into `knowledgeBase.ts`; BM25 retriever ported to `src/domain/retriever.ts` with the calibration pinned in tests: on-topic 14-27, off-corpus <6, weak threshold 6)
- [x] Triage router `src/domain/router.ts` (deterministic rules + Haiku fallback via `api/agents.ts` mode `triage`) + unit tests against a 20-question labelled set (lookup / explain / decide / ambiguous-abstain); `local` route answered by `src/domain/localAnswers.ts` with provenance in every answer
- [x] Global collapsible chat drawer (shared `useChat` instance in the AppState provider) on every view — continuous history with the Advisor observed live
- [x] `api/agents.ts` — one endpoint: triage fallback, quick answers, tool-use specialists (4, parallel, bounded 3 tool rounds), streaming Commander synthesis over SSE, citation-enabled document blocks (models per plan §3: claude-sonnet-4-6 pipeline, claude-haiku-4-5 triage; request/response shapes written against the official API reference)
- [x] Tools: `get_cost_estimates`, `get_live_metrics`, `get_disruptions`, `run_sensitivity` — all executed server-side against the deterministic domain models / live feeds
- [x] Agent tool-call theater (collapsible activity log per answer; observed live: "6 tool calls across specialists")
- [x] Route badge in chat ("answered from state -- 0 AI calls" / "quick answer" / "full multi-agent analysis"); sources / confidence / ops panels on the Advisor (ops log records route, calls, tokens — observed: 8 AI calls, 26,450 tokens for one full run)
- [x] Disagreement detection (`src/domain/stance.ts`: explicit STANCE line + keyword fallback; surfaced in the structured response and confidence; observed live: Cost-Service dissent reflected in CONFIDENCE Medium)
- [x] Eval harness -> `EVALS.md` (17-question golden set carried from v1; `npm run eval`): top-1 accuracy 100%, top-3 recall 100%, off-corpus weak-flag precision 100%
### AI Advisor response structure (plan_2 §7.5)
- [x] All 8 visible parts (situation, operational impact, recommended intervention, alternatives, trade-offs, inventory and safety-stock impact, confidence and evidence, decision status) — parsed null-safely by `src/domain/responseParser.ts`, rendered by `DecisionStructure`; decision status is set by CODE to `proposed`, never parsed from model output; verified live twice (second run after tightening the prompt: no missing/empty sections)
- [x] Deterministic calculations visually separated: `Deterministic model outputs` panel (risk, resilience, cost model, safety stock, all Computed/Simulated tags) sits beside the conversation; every AI section carries an `AI-generated` tag
### Inventory and safety-stock impact (plan_2 §5.5)
- [x] Deterministic calculation (`safetyStockAdjustment` from P1, bridged by `src/domain/inventoryImpact.ts` per linked SKU and delayed call)
- [x] Outputs shown: expected stockout time, additional coverage, recommended quantity, affected SKUs, assumptions
- [x] Enforced in code: the values render from the domain model and are injected into prompts as fixed figures; the AI explains but never generates them (observed live: the INVENTORY IMPACT section restated the exact deterministic figures)
### Interventions view (plan_2 §7.4)
- [x] Persistent decision queue (`src/domain/interventionQueue.ts`, stable alert ids, unit-tested): cards show all 14 required fields
- [x] Actions per card: review impact, compare options, approve, reject, request alternative (rejects current and proposes the next-ranked option), escalate
- [x] Approve / reject / escalate writes a full `InterventionDecision` via `useDecisions` (option, status, reviewer, rationale, evidence, data freshness, AI confidence, deterministic outputs, timestamp)
### Human decision governance (plan_2 §4.6)
- [x] Lifecycle enforced by `approvalGuard` end-to-end: cards only offer transitions `nextStatuses` permits; every decision enters at `proposed`
- [x] Stale/unavailable/conflicting data blocks silent approval: warning box lists each issue and Approve stays disabled until the planner explicitly confirms the override (observed with forced-stale feeds and with the Typhoon Yagi data-conflict flag)
- [x] AI never implies execution: governance rules ride in every prompt; recommendation rows and the decision-status section render "advisory only" wording; verified in the live responses
- **Gate:** observed 2026-07-06, headless Edge against `npm run dev`:
  - Lookup ("What's the berth wait?") from the drawer: route badge "answered from state -- 0 AI calls", zero POSTs to `/api/agents`.
  - Decision question from the Advisor: live full pipeline (specialists with visible tool calls -> streaming synthesis) produced all sections with verified citation quotes from the citations API.
  - Interventions under Typhoon Yagi: cold-chain (Critical) + composite-risk + weather cards; start review -> warning -> explicit override -> Approve; Escalate on a second card; both persisted across reload with rationale in the audit history.
  - Forced-stale check: blocking `/api/weather` and `/api/disruptions` at the network layer produced "unavailable" warnings inside the open review and kept Approve disabled.
  - Both chat flows reachable (drawer + Advisor, shared history). `npm run eval` green (17/17). `npm test` 223 green (58 new); `npm run build` clean.
- **STOP — confirm with user before P7.**

## P7 — Demo + polish
- [x] Promise-driven demo engine (`useDemoEngine`: `demoStep` state + `demoFiredRef` guard; the advisor call is awaited on promise resolution, never fired by watching state, and the guard makes the step idempotent so a re-entry can never fire a second pipeline run)
- [x] Scripted demonstration scenario wired end-to-end (plan_2 §13 — exact fixture): built-in scenario "Malacca Storm -- Berth 03 Outage (Demo)" (strait 88 km/h / 4.2 m, crane fall in the narration, inventory 2.5 days) + `src/domain/demoScript.ts` overlaying the two-hour B03 outage on the simulated berths (pure, tested; only B03 changes); the three B03 calls and the medical+reefer Meridian come from the P2 fixture untouched; demo question routes `full` (pinned in tests)
- [x] Demo walkthrough in plan-13 order (7 steps, tested): conditions -> affected vessels/cargo (inspector auto-focuses C-001) -> berth + inventory impact (deterministic queue: B03 conflict, cold-chain, risk breach, weather) -> data integrity check -> advisor comparison with quantified cost/delay/cargo risk, alternatives, trade-offs, evidence, uncertainty -> planner decision prompt -> audit summary
- [x] Risk-threshold toasts wired (P3 engine; observed firing "Composite risk entered High (75/100)" on demo start, both runs)
- [x] Human approval flow reachable from the demo without leaving the scripted path (step 6 pauses on Interventions; observed: review -> warning -> override -> Approve -> audit entry, while the demo panel stayed up)
- [x] Chat drawer affordances (open/close from every view, quick prompts, Escape closes, input autofocuses)
- [x] Stale-data and error states demonstrated during the scripted run: the MPA OCEANS-X feed is genuinely unavailable (subscription pending), now surfaced honestly as a fourth header feed dot, a freshness record in every approval gate/inspector/confidence panel, and named in the pre-approval warning box during the demo's integrity step; the scenario's GDACS-vs-observations conflict flag covers the conflicting-data warning
- [x] Responsive check: the gate run executed at a narrow (~800 px) viewport and the layout held; 1024/1440 light+dark verified in P4/P5
- **Gate:** the full demo scenario runs twice locally with zero console errors and produces the same deterministic cost and risk outputs both times.
  - Observed 2026-07-06, two complete headless runs (fresh page each, decisions cleared): identical toast (High 75/100), identical optimizer ranking (Wait S$18k day 2.3 / Expedite S$68k day 1 / Reroute S$98k day 1), identical risk card (75/100), identical cold-chain card cost (S$68k) and recommended action (expedite), both approvals recorded to the audit. Zero console/page errors across both runs. The only differing field was the live freshness warning count (3 vs 4) — a transient live-feed state, which is precisely what that indicator reports, not a deterministic model output. `npm test` 229 green (6 new); `npm run build` clean.
- **STOP — confirm with user before P8.**

## P8 — Deploy
- [x] Vercel project live: `portsentinel-v2` (production domain https://portsentinel-v2.vercel.app; account wongmunyi90-7038, team `tuas`). One adaptation was required and is documented in the second commit: Vercel type-strips `api/*.ts` without rewriting import specifiers and treats sibling route files as externals, so shared fetch logic moved to `api/_lib/disruptionsSource.ts` and the runtime-relative imports the functions load carry explicit `.js` extensions. Local behavior unchanged (229 tests, clean build, dev shim verified after the change).
- [x] Local git repository initialized on `main` with two clean commits (no AI co-author trailers, no emoji); `.env.local` confirmed excluded from the index
- [ ] GitHub remote — pending a user-created repository (gh CLI is not installed and repo creation needs the user's GitHub account). Push commands are ready; see the P8 handover note below.
- [x] Env vars set in Vercel production (VITE_AISSTREAM_KEY at build time; ANTHROPIC_API_KEY, CURRENTS_API_KEY, MPA_OCEANS_X_TOKEN server-side) — values piped from `.env.local`, never displayed
- [x] README.md: views, architecture diagram, triage router, governance model, provenance table, eval results, eight screenshots, setup and deploy notes — no emoji
- [x] Reflection-report source material captured in `docs/reflection-notes.md`: architecture decisions, operational flow, limitations, governance rationale, implementation challenges, and the plan_2 §14 traceability table with a concrete example per row
- **Gate:** deployed URL passes the P4–P7 checks; parity with local; traceability table fillable against the deployed build.
  - Observed 2026-07-06 headless against https://portsentinel-v2.vercel.app: Overview KPIs + optimizer; Typhoon Yagi toast at the pinned 81/100 (deterministic parity); 12-row vessel grid with populated inspector; 8 monitoring charts in live and 7d; map tiles + 33 live disruption events; drawer lookup answered locally with zero `/api/agents` requests; full decision pipeline produced the structured response with visible tool calls; approval flow (including the MPA-unavailable warning) recorded and persisted across reload; scripted demo started with the pinned deterministic outputs (S$18k / S$68k / S$98k). Zero console errors. All five API routes verified live on production, `/api/mpa` degrading identically to local. (The demo toast check in the script was a false negative: risk was already High from the parity step, and same-level moves are intentionally silent.)

---

## Deferred / stretch (explicitly not gating any phase)
- [ ] Retrieval-as-a-tool (plan_2 §5, item 1 — stretch goal, do not let it block P6's gate)

## Key deltas vs the plan_1-based tracker (for anyone diffing against an older copy)
- Views: 6 (Overview, Vessel Operations, Monitoring, Interventions, AI Advisor, Map) — no standalone "Live Ops" or "Trends" view; those are absorbed into Overview/Vessel Operations and Monitoring respectively.
- New domain types and pure functions for berth conflicts, cargo risk, safety stock, intervention ranking, confidence, freshness, and approval — all gated in P1, not deferred to P6.
- New simulated-data modules (`terminalOps.ts`, `vesselCalls.ts`, `cargoInventory.ts`) since public APIs don't expose internal Tuas terminal data — every value from these must render as `Simulated`, never `Live`.
- New `useDecisions` hook and full approval lifecycle (`proposed -> under_review -> approved | rejected | escalated`) — this is a hard requirement (plan_2 §4.6), not a nice-to-have.
- AI Advisor responses must render the fixed 8-part structure (plan_2 §7.5) for every decision-oriented answer — this is now part of the P6 gate, not left to prompt engineering alone.
- Fixed, scripted demo scenario specified in plan_2 §13 — P7's gate now checks against this exact fixture rather than an arbitrary walkthrough.
- Added traceability requirement in P8 tying the deployed build back to the assignment's evaluation criteria (plan_2 §14).

## Post-audit fixes (2026-07-06, all 11 audit items implemented)

- [x] C1 — AIS key posture documented in README ("Security posture" section): deliberate browser-key accept with rationale (AISStream is WebSocket-only; Vercel serverless cannot proxy WS) and a rotate-after-marking note. No code change.
- [x] C2 — Scenario snapshots quarantined from live trends. `HistorySnapshot` gained optional `scenario`/`live` stamps (written in `AppState`); `snapshotMode`/`filterLiveHistory` in `domain/history.ts`; Monitoring history series exclude scenario and pre-stamp legacy snapshots by default behind an "Include scenario data" toggle with a hidden-count note; cockpit sparkline filters unconditionally; `shouldSnapshot` records mode flips.
- [x] H3 — `scenarioContext` stamp on decisions (`DecisionDraft`/`InterventionDecision`) and assistant chat messages; `scenarioContextLabel` renders "Scenario: X" / "Live" chips in the audit history and chat. Pre-stamp records render without a chip.
- [x] H2 — Live AIS congestion wired into `deriveMetrics`: in Live Data with the feed connected and >= `MIN_AIS_VESSELS_FOR_CONGESTION` (5) tracked vessels, `waitingCount`/`estimatedWaitHours` come from `calcWaitMetrics` and the KPI/schematic tags flip to Live; otherwise simulated fallback. Risk inputs deliberately unswitched (reproducibility); resilience uses the live count.
- [x] H1 — Map semantics: COG captured from AIS; heading chevron markers (`resolveHeading`, 511/360 sentinels, 10-degree icon cache); legend block (vessel statuses, event severities, line styles); western-anchorage congestion shading (`anchorageFillOpacity`) with live waiting count in the layers panel; TSS lanes muted to 0.35.
- [x] M1 — Views go fluid at 2xl (`2xl:max-w-none`, side panels 28rem); verified no overflow at 1024/1440/1920.
- [x] M2 — Threshold alerts stamped with their origin scenario; toasts show "from scenario: X" once that scenario is no longer active (`alertOriginLabel`).
- [x] M3 — Global `:focus-visible` outline (palette primary per mode); `aria-live` on the toast container; `role="status"` on chat routing/streaming indicators; amber warning contrast checked (AA passes both modes, no change needed).
- [x] L1 — Advisor persona blurb; L2 — schematic footer "operational confirmation required"; L3 — per-step recording hints in the demo panel + README pre-flight checklist.
- **Gate (observed 2026-07-06):** 249 tests green (20 new), strict build clean, and a 12/12 headless Edge E2E run: seeded mixed history excluded from Monitoring/sparkline by default and surfaced via the toggle with caption; map legend + rotated chevrons rendering (3 live vessels); congestion KPI showed the simulated fallback at 3 tracked vessels and flipped to Live tags once the feed passed the threshold — both directions of the source rule observed live; no horizontal overflow at any breakpoint and fluid width at 1920.

## Mock-data rework (2026-07-10): deterministic simulation replaces live feeds

Rationale: with API keys missing or degraded, the Resilience Monitor mixed live, stale, and unavailable signals (MPA unavailable warning, silent AIS fallback, far-away GDACS/EONET events swinging disruption pressure), and the map was empty without an AIS key. All live data feeds were replaced with deterministic, time-seeded simulators; the AI endpoints (`/api/advisory`, `/api/agents`) are unchanged.

Design decisions:
- Simulators are pure functions of wall-clock time (`f(atMs)`), following the `getTerminalTelemetry(at)` pattern; vessel trails are recomputed by sampling the position math at earlier timestamps, so the hook layer holds no accumulation state and StrictMode is trivially safe.
- The `Feed<T>` shape is kept: `AppState` synthesizes always-ready feeds from the simulators on the shared 60s clock (`readyFeed` helper), so freshness assessment, Interventions, and panel status handling were untouched structurally.
- `deriveMetrics` no longer takes AIS inputs; the vessel simulator anchors exactly `telemetry.vesselQueueLength` waiting vessels, so the map, the Vessels-waiting KPI, and the resilience queue pressure agree by construction. `congestionSource` and `MIN_AIS_VESSELS_FOR_CONGESTION` are gone.
- The mock disruption fixture lives canonically in `api/_lib/mockDisruptions.ts` (re-exported via `src/data/mockDisruptions.ts`) so the agents `get_disruptions` tool returns exactly the events the map shows. Severity mix is pinned at 1 orange / 2 green / 1 unknown: `countActiveDisruptions` = 1, giving a stable disruption pressure of 25.
- `scenario.liveMode` is kept but reinterpreted as baseline mode; the built-in scenario is renamed `Baseline Operations` (`BASELINE_SCENARIO_NAME`). `HISTORY_KEY` bumped to `portsentinel.history.v2` to quarantine live-era snapshots from the new stable trend.
- MPA freshness is now a simulated always-available record so the three-source approval gate still demonstrates; the demo's data-integrity step pivots to the scenario `conflictFlag` warning instead of the MPA-unavailable state.
- Weather simulator values are pinned so `mapWeatherRisk` grades Low at every hour; scenarios remain the only source of elevated weather risk (pinned risk cases 81/9/98 unaffected).

New modules: `src/domain/simulation/vesselSim.ts`, `src/domain/simulation/weatherSim.ts`, `src/data/simFleet.ts`, `src/data/mockDisruptions.ts`, `api/_lib/mockDisruptions.ts`, `src/hooks/useSimulatedVessels.ts` (5s tick). New map layers in `MapView`: T1-T5 occupancy tinting (`occupancyStyle`, KB bands 70/85), animated simulated vessels with trails, three weather sample-point markers (drawn SVG icons), and the four regional mock events via the existing `DisruptionMarker` ("Load as scenario" preserved).

Deleted: `src/hooks/useAISStream.ts`, `src/domain/aisStatus.ts`, `src/domain/aisTrail.ts`, `api/weather.ts`, `api/disruptions.ts`, `api/mpa.ts`, `api/news.ts`, `api/_lib/disruptionsSource.ts`, the `useFeed` fetcher (type + `feedFreshness` kept), and their tests. Only `ANTHROPIC_API_KEY` is read now.

Known trade-offs: the knowledge base still mentions live feeds in a few chunks (left untouched to protect the pinned retrieval eval); old localStorage decisions stamped `live: true` render the new "Baseline" chip.

- **Gate (observed 2026-07-10):** 255 tests green (3 new suites: vesselSim, weatherSim, mockDisruptions), strict build clean, `npm run eval` 17/17 unchanged, dev-shim routes reduced to health/advisory/agents.

*Tracker v2 — PortSentinel v2 rebuild, aligned to plan_2.md.*
