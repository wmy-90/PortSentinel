# PortSentinel v2 — Technical Blueprint

> Full TypeScript rebuild of PortSentinel. Fresh code; only curated *content* and hard-won *lessons* carry over from v1 (`../PortSentinel`, read-only reference).
> Build model: Fable. Workflow: fully local until Phase 8. Gate-by-gate with user check-ins.

---

## 1. What this is

A production-grade AI resilience control tower for Tuas Mega Port, Singapore, designed for Sealink Asia Logistics, a fictional Tier-1 3PL.

PortSentinel combines live public maritime and weather feeds with clearly labelled simulated terminal telemetry. It detects disruption risks, quantifies vessel, cargo, inventory, and cost impacts, compares intervention options, and recommends an operational response.

The platform is decision-support software, not an autonomous port-control system. Every recommendation remains advisory until a human planner reviews and records a decision.

**Why v2 exists:** v1 shipped and works, but it grew a 750-line god component, could only run its `/api` functions on deployed Vercel (never locally), always fired 5 AI calls even for trivial questions, and forgot all state on refresh. v2 fixes those and adds four flagship features + three new data sources, on a clean typed architecture.

---

## 2. Production-grade standards (non-negotiable)

- **No emoji anywhere** — not in the UI, not in these docs, not in commit messages, not in code comments. This is an enterprise operations tool.
- **Icons are a real icon set** — `lucide-react` (tree-shakeable SVG). Sidebar nav, dark toggle, demo control, status indicators, buttons all use lucide icons, never glyph characters or emoji.
- **Data-source provenance** is shown as a small styled status dot (colored `<span>`) + a text label — `Live`, `Simulated`, `AI-generated`, `Computed` — never a glyph like a bullet character. One `<SourceTag variant=…>` component owns this.
- **Visual language**: restrained, professional, consistent spacing scale, one accent per state; the validated data-viz palette for charts. Accessible contrast in light and dark. No decorative flourishes.
- **Every surface handles loading / empty / error / stale states explicitly** — no blank panels, no crashes when a feed is down.

---

## 3. Stack & tooling

| Layer | Choice |
|---|---|
| Language | TypeScript strict (`strict: true`, `noUncheckedIndexedAccess`) |
| Framework | React 18 + Vite (`react-ts` template) |
| Styling | Tailwind CSS v3, dark mode via `class` |
| Icons | `lucide-react` (SVG icon set — the only icon source) |
| Charts | Recharts |
| Map | Leaflet + React-Leaflet |
| AI | `@anthropic-ai/sdk` — `claude-sonnet-4-6` (specialists/synthesis), `claude-haiku-4-5` (triage fallback) |
| Tests | vitest from Phase 0 (`environment: 'node'`) |
| Local API | Express dev shim — mounts `api/*` handlers, Vite proxies `/api` -> shim |
| Deploy (P8 only) | Vercel serverless + GitHub |

**Local dev is the headline fix.** Handlers use Vercel-compatible `(req, res)` signatures but run locally under a small Express shim (`dev-server/shim.ts`), so the full AI + data stack works with `npm run dev` and `.env.local` — no `vercel login`, no deploy. At P8 the same handlers deploy to Vercel unchanged.

Commands: `npm run dev` (UI + shim), `npm test`, `npm run eval`, `npm run build`.

---

## 4. Architecture (fixing v1's weaknesses)

### 4.1 No god component
v1 held all state in one ~750-line `App.jsx`. v2 uses typed hooks, each owning one concern; views compose them:
- `useScenario` — built-in + custom scenarios, sim overrides, reset semantics, load-from-disruption
- `useDerivedMetrics` — pure `useMemo` derivation (v1 used effect+setState, which caused ordering bugs)
- `useAgentPipeline` — triage routing + RAG + tool-use orchestration + opsStats
- `useChat` — chat history shared by the drawer and the AI Advisor view
- `useHistory` — persisted snapshots (localStorage) for trends
- `useDemoEngine` — promise-driven scripted demo
- `useAlerts` — risk-threshold toasts
- `useAISStream` — StrictMode-safe WebSocket vessel feed with trails
- `useDecisions` — persisted intervention decisions, approval status, reviewer rationale, and audit timestamps
- `useView` — sidebar router (Overview | Vessel Operations | Monitoring | Interventions | AI Advisor | Map)

### 4.2 Typed domain core first (`src/domain/`)
`types.ts` defines every shape before any UI: `Vessel`, `Metrics`, `Sim`, `Scenario`, `AgentSections`, `OptionEstimate`, `Disruption`, `KBChunk`, `Usage`, `HistorySnapshot`, `Route` (`'local' | 'quick' | 'full'`). Pure logic lives here as tested functions: `riskScore`, `resilienceScore`, `costModel`, `projection`, `optimizer`, `vesselClassifier`, `weatherMapper`, `router`, `retriever`, `citations`, `stance`, `contextBuilder`, `responseParser`.

Additional operational types:

- `BerthStatus` — berth ID, occupancy, assigned vessel, availability, delay, crane capacity
- `VesselCall` — vessel, ETA, assigned berth, cargo profile, delay, status, priority
- `CargoProfile` — container count, reefer count, medical cargo, urgency, inventory dependency
- `TerminalTelemetry` — berth occupancy, yard utilisation, crane productivity, queue length
- `OperationalAlert` — trigger, severity, affected assets, predicted start, confidence
- `InterventionOption` — action, cost, delay impact, cargo risk, inventory impact, feasibility
- `InterventionDecision` — proposed option, status, reviewer, rationale, timestamp
- `ApprovalStatus` — `proposed | under_review | approved | rejected | escalated`
- `SafetyStockImpact` — affected SKU, stockout time, extra coverage, recommended quantity
- `DataFreshness` — source timestamp, stale threshold, availability status

`AgentSections` must contain:

- `situation`
- `operationalImpact`
- `recommendedIntervention`
- `alternativeOptions`
- `tradeOffs`
- `inventoryImpact`
- `confidence`
- `evidence`
- `dataLimitations`
- `approvalStatus`

Additional pure domain functions:

- `berthConflictDetector`
- `cargoRiskScore`
- `safetyStockAdjustment`
- `interventionRanker`
- `recommendationConfidence`
- `dataFreshnessGuard`
- `approvalGuard`

### 4.3 One AI endpoint
`api/agents.ts` handles specialists, synthesis, and the escalation brief (v1 kept a duplicate legacy `/api/chat` with copy-pasted prompts). One place for the system prompts and SSE code.

### 4.4 Hard constraints (carried from v1 pain — see CLAUDE.md)
- **Never fire an AI call in the same effect pass that mutates scenario/sim state** — stale closures put wrong values in the context (this killed v1's auto-brief). Sequence async on promise resolution, never state-watching; demo engine uses `demoStep` state + a `demoFiredRef` guard.
- **Recharts + Leaflet ignore Tailwind `dark:`** — pass explicit hex per mode via a `darkMode` prop.
- **`useAISStream` must tolerate StrictMode double-mount** — effect cleanup that survives dev double-connect (v1 threw "send on CONNECTING").
- **Tests + evals run under vitest, not raw node** — source uses extensionless ESM imports.
- **Verify every new API + the tool-use/citations interaction against official docs during the phase — never guess request/response shapes.**

### 4.5 Corrections to v1 plan drift (verified against v1 code 2026-07-03)
- Risk gate cases compute **81/High** (Typhoon Yagi defaults), **9/Low** (min), **98/Critical** (max) — NOT plan-v1's stale 86/4/100. Pin these in tests.
- Terminal zones are the GeoJSON-derived coords: lat **1.210–1.281**, lon **103.612–103.657**, 5 equal lat bands (see v1 `vesselClassifier.js`).
- Escalation parser: REASON clause optional and null-safe (`(match[2] ?? '').trim()`) — v1's crash.

### 4.6 Human decision governance

PortSentinel never presents a recommendation as an executed operational action.

Every intervention follows this lifecycle:

`proposed -> under_review -> approved | rejected | escalated`

The planner may:

- Approve the recommendation
- Reject it with a reason
- Request an alternative
- Escalate it to a supervisor
- Compare it against other viable options

Each recorded decision stores:

- Selected intervention
- Decision status
- Planner rationale
- Supporting evidence
- Data freshness
- AI confidence
- Deterministic model outputs
- Timestamp

If critical data is stale, unavailable, or conflicting, the interface must display a clear warning before approval. The AI must state uncertainty and must not imply that an action has been completed.

---

## 5. New capabilities

1. **Agentic tool-use.** Specialists become real agents via Anthropic tool-use rather than context-stuffing. Tools: `get_cost_estimates` (runs cost model server-side), `get_live_metrics`, `get_disruptions` (GDACS/EONET), `run_sensitivity` (optimizer). RAG docs stay citation-enabled document blocks so verified citations are preserved. Retrieval-as-a-tool is a stretch goal. Per-agent tool-call traces feed hero #2.
2. **History & trends.** `useHistory` persists size-bounded snapshots (resilience, risk, berth wait, weather, occupancy, disruption count) to localStorage on change + interval. Trends view charts 24h/7d. Survives refresh.
3. **What-if optimizer.** Pure `optimize(optionEstimates, constraints)` -> cost-minimal viable option + crossover thresholds ("reroute beats waiting once berth wait exceeds Xh", solved from the cost formulas). Powers hero #4; injected into AI context.
4. **Scenario builder.** Form to author custom scenarios (name, berth wait, inventory, urgency, weather, cargo, alternate port), persisted locally, appearing in the scenario switcher. A live GDACS typhoon can also be loaded as a scenario. Demo stays pinned to a built-in scenario.

### 5.5 Inventory and safety-stock impact

PortSentinel estimates how a maritime delay affects downstream inventory.

Inputs:

- Predicted delay duration
- Current inventory
- Average daily demand
- Cargo quantity
- Cargo priority
- Existing safety-stock coverage
- Service-level requirement

Outputs:

- Expected stockout time
- Additional coverage required
- Recommended safety-stock quantity
- Affected SKUs
- Assumptions and limitations

The calculation is deterministic. The AI may explain the result but must not invent inventory values.

---

## 6. Triage router (fixes v1's always-5-calls flaw)

Every question first hits `src/domain/router.ts`:
- **Deterministic first**: keyword/intent rules classify obvious cases (a lookup like "what's the berth wait?" -> `local`).
- **Haiku fallback** (`claude-haiku-4-5`) only when rules are ambiguous.
- Routes: **`local`** — answered from state, 0 AI calls; **`quick`** — one Sonnet call, simple explanation; **`full`** — 4 specialists + Commander synthesis, for decisions/analysis.
- The chosen route is shown in the chat ("answered from live data" / "quick answer" / "full multi-agent analysis") and logged in the ops panel.

Unit-test the deterministic rules with a labelled question set (lookup / explain / decide).

---

## 7. Layout — port resilience command center

`AppShell` uses the following primary views:

1. Overview
2. Vessel Operations
3. Monitoring
4. Interventions
5. AI Advisor
6. Map

Historical 24-hour and 7-day trends are integrated into Monitoring rather than placed in a separate top-level view.

Each view is its own component consuming shared hooks, with fewer and larger panels than v1's dense scroll. The top status strip retains the resilience badge, feed status, clock, dark toggle, and Demo control.

**Chat:** a global collapsible drawer is available on every view for quick questions. It shares `useChat` with AI Advisor, and history remains continuous across both.

Baseline: responsive to approximately 1024px, dark mode on all UI, and `<SourceTag>` provenance labels.

### 7.1 Overview

The Overview page provides an immediate operational summary.

Required KPI cards:

- Port resilience score
- Berth occupancy
- Vessels waiting
- Average berth waiting time
- Yard utilisation
- Active disruptions
- Containers at risk

The main visual is a schematic terminal overview showing:

- Berths
- Berthed vessels
- Waiting vessels
- Yard blocks
- Crane status
- Congested zones
- Disruption overlays

A true 3D model is not required. The visual may use a clean isometric schematic or simplified operational map.

### 7.2 Vessel Operations

Use a searchable and filterable master-detail layout.

The main data grid displays:

- Vessel name
- ETA
- Assigned berth
- Cargo type
- Container volume
- Delay
- Risk level
- Operational status

Filters include:

- Arriving
- Berthed
- Waiting
- Delayed
- Medical cargo
- Reefer cargo
- High priority

Selecting a vessel opens a right-side inspector showing:

- Current position
- Assigned berth
- Cargo profile
- Predicted delay
- Weather exposure
- Reefer and medical containers
- Inventory dependency
- Recommended intervention
- Supporting evidence

### 7.3 Monitoring

Use a small-multiples chart layout for rapid comparison.

Required monitoring series:

- Berth occupancy
- Vessel queue length
- Average waiting time
- Yard utilisation
- Crane productivity
- Weather severity
- Reefer dwell time
- Equipment availability

Each chart displays:

- Current value
- Minimum
- Maximum
- Average
- Warning threshold
- Forecast trend
- Source provenance
- Last updated time

Users may switch between live, 24-hour, and 7-day views.

### 7.4 Interventions

The Interventions view is a persistent operational decision queue.

Each intervention card displays:

- Alert title
- Severity
- Probability
- Predicted start time
- Affected vessels
- Affected containers
- Cargo risk
- Inventory impact
- Recommended action
- Alternative actions
- Estimated cost
- Confidence
- Data freshness
- Approval status

Available actions:

- Review impact
- Compare options
- Approve
- Reject
- Request alternative
- Escalate

### 7.5 AI Advisor

Every decision-oriented response must use the following visible structure:

1. Situation
2. Operational impact
3. Recommended intervention
4. Alternative options
5. Trade-offs
6. Inventory and safety-stock impact
7. Confidence and evidence
8. Decision status

The recommendation must separate deterministic calculations from AI-generated interpretation.

---

## 8. Flagship features (production-grade, no emoji)

1. **Resilience-score cockpit.** A deterministic 0–100 resilience index supported by live trends, port KPIs, and a short AI explanation.
2. **Vessel and berth operations workspace.** A searchable master-detail interface for vessel calls, berth assignment, cargo exposure, and predicted delays.
3. **Intervention queue with human approval.** A ranked list of recommended actions with quantified impact, alternatives, confidence, evidence, and decision recording.
4. **Live disruption map.** A full-bleed Leaflet map showing Tuas operational zones, AIS vessels, trails, shipping lanes, and GDACS/EONET disruption overlays. A real event can be loaded as a scenario, and the map degrades to zones and vessels if the disruption feed is empty.

The AI Advisor retains compact tool-call traces as a supporting transparency feature, not as a primary product outcome. The deterministic decision optimizer remains available within Overview and Vessel Operations.

---

## 9. Data sources

| Data | Source | Key? | Handler | Notes |
|---|---|---|---|---|
| Vessel positions | AISStream WebSocket | browser key | (client hook) | trails; StrictMode-safe |
| Vessel arrivals/movements | MPA OCEANS-X | registration token (server) | `api/mpa.ts` | cross-validates AIS berth numbers; degrade to AIS-only |
| Malacca Strait marine | Open-Meteo | none | `api/weather.ts` | keep from v1 |
| Singapore local weather | data.gov.sg NEA | none | `api/weather.ts` | station-level rainfall/wind, richer than Open-Meteo SG point |
| Disruption events | GDACS + NASA EONET | none | `api/disruptions.ts` | typhoons/quakes/floods, severity; feeds Maritime agent + hero #1 |
| Maritime news | Currents API | server key | `api/news.ts` | keep from v1 |
| AI advisory | Anthropic | server key | `api/advisory.ts` | keep from v1 |
| Terminal operations telemetry | Simulated dataset | none | `src/data/terminalOps.ts` | berth occupancy, yard utilisation, crane productivity, queue length |
| Vessel call schedule | Simulated dataset | none | `src/data/vesselCalls.ts` | ETA, berth assignment, cargo profile, operational status |
| Cargo and inventory profile | Simulated dataset | none | `src/data/cargoInventory.ts` | reefer cargo, medical cargo, stock coverage, demand assumptions |
| Decision audit history | Local storage | none | `useDecisions` | approval status, reviewer rationale, timestamps |

**Verify each new source's request/response shape live against its docs during P2. Never guess.** Each new source must degrade gracefully (feed unavailable -> UI shows a muted "unavailable", app keeps working).

Public APIs do not provide complete internal Tuas terminal operations data.

Any berth assignment, crane productivity, yard utilisation, cargo priority, container risk, or inventory quantity that does not come from a verified source must be labelled `Simulated`.

Derived risk, resilience, cost, and safety-stock values must be labelled `Computed`.

---

## 10. Content carried from v1 (data only, with paths)

- `../PortSentinel/src/data/knowledgeBase.js` — 42 chunks (-> `knowledgeBase.ts`)
- `../PortSentinel/src/data/scenarios.js` — built-in scenario data
- `../PortSentinel/src/data/port-zones.json`
- `../PortSentinel/tests/eval-retrieval.test.js` — 17-question golden set
- Retriever calibration: on-topic scores 14–27, off-corpus <6, weak threshold 6
- Chart palette (validated with the dataviz six-checks): light `#2a78d6`/`#1baf7a`/`#eda100`, dark `#3987e5`/`#199e70`/`#c98500`, danger `#d03b3b`
- Risk weights (Port 30, Weather 25, Inventory 25, Urgency 20), thresholds 40/70/85; cost assumptions (holding S$8k/day, SLA S$25k/day, expedite S$60k, reroute base 40/90/150k) — as domain constants

v1's ~62 tests are the behavioral reference for the ported utils: re-implement in TS, keep behavior pinned by fresh tests.

---

## 11. Phases (each ends with a local gate + user check-in)

- **P0 Scaffold** (~1–2h): Vite react-ts, Tailwind, lucide-react, vitest, Express shim + Vite proxy, `/api/health` stub, `AppShell` + sidebar nav + `useView` shell. **Gate:** one command serves UI and local API; nav switches empty views; 1 test green; strict build clean.
- **P1 Domain core** (~4h): `types.ts` + risk, resilience, cost, projection, optimizer, vesselClassifier, weatherMapper — each with tests. **Gate:** `npm test` green; risk gate cases = 81/9/98.
- **P2 Data layer** (~4h): StrictMode-safe AIS hook (trails); shim handlers for Open-Meteo, NEA, MPA OCEANS-X, GDACS/EONET, news, advisory; `useHistory` store. **Gate:** live vessels + weather + disruptions locally; snapshots survive refresh; every source degrades gracefully.
- **P3 State hooks** (~2h): useScenario (custom + load-from-disruption), useDerivedMetrics (pure memo), useAlerts. **Gate:** risk + resilience react to scenario/sliders/disruptions; conflicts computed.
- **P4 Overview + Vessel Operations** (~5h): resilience cockpit, KPI strip, schematic terminal overview, vessel data grid, filters, vessel inspector, cargo and inventory exposure. **Gate:** both views work in light and dark mode at 1024px and 1440px; vessel selection updates the inspector; every value has provenance.
- **P5 Monitoring + Map + Scenario Builder** (~5h): small-multiple monitoring charts, 24h/7d trends, live disruption map, custom scenario builder, load-disruption-as-scenario flow. **Gate:** monitoring thresholds and trends work; map shows vessels, zones, and disruption events; simulated and live data are clearly separated.
- **P6 AI Advisor + Interventions** (~8h): RAG, triage router, global chat drawer, tool-use agents, streaming synthesis, citations, intervention ranking, standard response schema, approval workflow, decision history, confidence and freshness warnings, compact tool-call traces, disagreement detection, and the eval harness. **Gate:** a lookup question uses zero AI calls; a decision question produces structured alternatives; the planner can approve, reject, request an alternative, or escalate; both flows remain reachable from the drawer and AI Advisor; eval green.
- **P7 Demo + polish** (~3h): scripted disruption scenario, promise-driven demo engine, alerts, human approval flow, audit record, drawer affordances, responsive polish, and stale-data/error demonstrations. **Gate:** the full scenario runs twice without console errors and produces the same deterministic cost and risk outputs.
- **P8 Deploy** (~2h): new GitHub repo + Vercel project (handlers unchanged), env vars, README + screenshots. **Gate:** deployed parity with local.

---

## 12. Verification per phase

Each gate is checked by running the thing, not by inspection: P0–P2 via `npm run dev` + `curl` the shim routes + browser; P1/P6 via `npm test` / `npm run eval`; P4/P5/P7 via headless-Chrome screenshots (light + dark, 1024 + 1440); P6 by asking a lookup question (expect 0 AI calls) and a decision question (expect full pipeline + tool calls); P8 by re-running the P4–P7 checks on the deployed URL. Do not tick a progress.md box until its gate is observed.

---

## 13. Demonstration scenario

The primary demonstration uses a combined weather and berth-congestion event.

Initial conditions:

- Severe weather develops near the Malacca Strait
- Crane productivity is predicted to fall
- Berth 03 becomes unavailable for two hours
- Three vessels are affected
- One vessel carries medical and reefer cargo
- Downstream inventory has limited remaining coverage

User question:

> “If Berth 03 remains unavailable for two hours, what is the lowest-risk recovery plan?”

The system must:

1. Identify the affected vessels and cargo
2. Estimate berth and inventory impacts
3. Compare waiting, berth reassignment, rerouting, and safety-stock adjustment
4. Quantify cost, delay, and cargo risk
5. Recommend one intervention
6. Present alternatives and trade-offs
7. Show evidence and uncertainty
8. Require the planner to approve, reject, or escalate
9. Save the decision in the audit history

---

## 14. Assignment traceability

| Assessment area | PortSentinel evidence |
|---|---|
| Industry authenticity | Vessel calls, berth congestion, cargo prioritisation, weather disruption, rerouting, and safety-stock impacts |
| Technical robustness | Typed domain core, API fallbacks, deterministic calculations, tests, evals, and local development |
| UI/UX | KPI cockpit, vessel master-detail view, monitoring charts, intervention queue, map, and chat |
| Critical reflection | Human approval, stale-data warnings, source provenance, uncertainty, hallucination risk, and audit history |
| Conversation demo | Fixed weather and berth-congestion what-if scenario |
| Reflection report | Architecture, operational flow, limitations, governance, and implementation challenges |

