# KICKOFF — start the v2 rebuild in a new chat

Open a new Claude Code chat in `c:\_School\SupplyChain4.0\PortSentinelV2\` and set the model to **Fable 5**. Then paste the prompt below.

---

## Paste this as your first message

```
Set the model to Fable 5 if it is not already.

Read CLAUDE.md, plan.md, and progress.md in this folder in full before doing anything.

We are building PortSentinel v2 — a production-grade TypeScript rebuild that adds
human decision governance and vessel/berth operations on top of the v1 feature set.
Rules that matter most:
- Production-grade, NO emoji anywhere (UI, docs, commits, comments). Icons = lucide-react.
  Data-source labels via a <SourceTag> component (Live / Simulated / AI-generated / Computed).
- Six views: Overview, Vessel Operations, Monitoring, Interventions, AI Advisor, Map.
  There is no standalone "Live Ops" or "Trends" view — Monitoring absorbs trends.
- Every intervention recommendation is advisory only and follows a strict lifecycle:
  proposed -> under_review -> approved | rejected | escalated. The AI must never imply
  an action has already been executed, and must show a clear warning before approval
  if the underlying data is stale, unavailable, or conflicting.
- Any berth assignment, crane productivity, yard utilisation, cargo priority, or
  inventory quantity that isn't from a verified live source must be labelled Simulated,
  not Live. Public APIs do not expose internal Tuas terminal data — see plan.md section 9.
- Fully local until Phase 8 (Express dev shim runs the /api routes; no GitHub/Vercel until P8).
- Execute ONE phase at a time. Stop at each phase gate and wait for my confirmation
  before the next phase.
- v1 at ../PortSentinel is read-only reference — port data/content, never modify it.

Start with Phase 0 (Scaffold). When you hit the P0 gate, stop and show me the result.
```

---

## Before you start (env checklist)

Create `.env.local` in `PortSentinelV2/` (never commit it):

```
VITE_AISSTREAM_KEY=...     # copy from ../PortSentinel/.env.local
ANTHROPIC_API_KEY=...      # copy from ../PortSentinel/.env.local
CURRENTS_API_KEY=...       # copy from ../PortSentinel/.env.local
MPA_OCEANS_X_TOKEN=...     # NEW — register at oceans-x.mpa.gov.sg (P2 needs it; app degrades to AIS-only without it)
```

GDACS, NASA EONET, Open-Meteo, and data.gov.sg NEA need no keys.

Terminal operations, vessel call schedule, and cargo/inventory data (P2, `src/data/terminalOps.ts`,
`vesselCalls.ts`, `cargoInventory.ts`) are simulated datasets checked into the repo — no keys or
registration needed, but every value they produce must render with a `Simulated` source tag, never `Live`.

## Notes
- v1 stays untouched and stays deployed (portsentinel-nine.vercel.app) as your fallback the whole time.
- The four docs in this folder are self-contained — the new chat needs nothing from the old one.
- This build is larger than a minimal rebuild: it adds a full human-approval workflow
  (Interventions view, `useDecisions`, audit history) and a Vessel Operations master-detail
  workspace on top of the original four hero features. Budget accordingly — P4–P6 each run
  longer than in a lean scope, and P6 in particular now gates on the approval lifecycle and
  the mandatory 8-part AI Advisor response structure, not just the tool-use pipeline.
- The scripted demo scenario (Berth 03 unavailable for two hours) is fixed in plan.md
  section 13 — use that exact fixture for P7, don't improvise a substitute.
- If you want to save cost on the routine UI phases (P4/P5), you can switch to Opus 4.8
  fast-mode for those and back to Fable 5 for the design-heavy phases (P1, P6). Optional.
