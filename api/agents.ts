import Anthropic from '@anthropic-ai/sdk';
import { getMockDisruptionsResult } from './_lib/mockDisruptions.js';
import { estimateOptions } from '../src/domain/costModel.js';
import { optimize } from '../src/domain/optimizer.js';
import type { CostModelInputs } from '../src/domain/costModel.js';
import type { ApiRequest, ApiResponse } from './_lib/types';

// The ONE AI endpoint (plan 4.3): triage fallback, quick answers, and the
// full pipeline (4 tool-use specialists + streaming Commander synthesis with
// verified citations) all live here. Clients are constructed per request so
// the dev shim's env loader runs first. Request/response shapes for tool use
// and citations follow the official Anthropic API documentation.
//
// Models per plan section 3: claude-sonnet-4-6 for specialists and synthesis,
// claude-haiku-4-5 for the triage fallback only.

const SPECIALIST_MODEL = 'claude-sonnet-4-6';
const TRIAGE_MODEL = 'claude-haiku-4-5';

interface DocPayload {
  id: string;
  title: string;
  source: string;
  text: string;
}

interface AgentsRequestBody {
  mode?: 'triage' | 'quick' | 'full';
  question?: string;
  context?: string;
  docs?: DocPayload[];
  specialistDocs?: Partial<Record<SpecialistKey, DocPayload[]>>;
  costInputs?: CostModelInputs;
  metricsSnapshot?: Record<string, unknown>;
}

type SpecialistKey = 'portOps' | 'maritime' | 'inventory' | 'costService';

const SPECIALISTS: Record<SpecialistKey, { title: string; focus: string }> = {
  portOps: {
    title: 'Port Operations specialist',
    focus: 'berth availability, terminal congestion, queue dynamics, and in-port shifts at Tuas',
  },
  maritime: {
    title: 'Maritime Risk specialist',
    focus: 'strait weather, transit risk, regional disruption events, and reroute feasibility',
  },
  inventory: {
    title: 'Inventory specialist',
    focus: 'downstream inventory coverage, cold-chain and pharma compliance, and safety stock',
  },
  costService: {
    title: 'Cost-Service specialist',
    focus: 'cost of delay versus reroute versus expedite, SLA exposure, and customer impact',
  },
};

// ---------------------------------------------------------------------------
// Tools (executed server-side against deterministic domain models)
// ---------------------------------------------------------------------------

const TOOLS: Anthropic.Tool[] = [
  {
    name: 'get_cost_estimates',
    description:
      'Run the deterministic cost model for the current scenario. Returns wait / reroute / expedite estimates with arrival day, total cost in SGD, stockout exposure, and cost breakdowns. Call this before discussing any costs.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_live_metrics',
    description:
      'Get the current derived operational metrics snapshot (risk, resilience, occupancy, queue, effective inputs, freshness). Call this when you need current values rather than the narrative context.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_disruptions',
    description:
      'Fetch the simulated regional disruption events (deterministic fixture: storms, marine incidents, haze) with severity and coordinates. Call this when regional disruption status matters to your analysis.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'run_sensitivity',
    description:
      'Run the what-if optimizer at a hypothetical berth wait to see which option becomes cheapest and where the crossover thresholds sit. Input berth_wait_hours between 0 and 96.',
    input_schema: {
      type: 'object',
      properties: {
        berth_wait_hours: {
          type: 'number',
          description: 'Hypothetical berth wait in hours (0-96)',
        },
      },
      required: ['berth_wait_hours'],
      additionalProperties: false,
    },
  },
];

async function executeTool(
  name: string,
  input: Record<string, unknown>,
  body: AgentsRequestBody,
): Promise<string> {
  switch (name) {
    case 'get_cost_estimates': {
      if (!body.costInputs) return JSON.stringify({ error: 'cost inputs not provided by client' });
      return JSON.stringify(estimateOptions(body.costInputs));
    }
    case 'get_live_metrics': {
      return JSON.stringify(body.metricsSnapshot ?? { error: 'metrics snapshot not provided by client' });
    }
    case 'get_disruptions': {
      // Same fixture the UI renders, so tool answers always match the map.
      const result = getMockDisruptionsResult();
      const active = result.disruptions.filter((d) => d.severity === 'red' || d.severity === 'orange');
      return JSON.stringify({
        activeCount: result.activeCount,
        trackedCount: result.trackedCount,
        source: 'deterministic simulation',
        events: (active.length > 0 ? active : result.disruptions).slice(0, 12).map((d) => ({
          id: d.id,
          title: d.title,
          category: d.category,
          severity: d.severity,
          lat: d.lat,
          lon: d.lon,
        })),
      });
    }
    case 'run_sensitivity': {
      if (!body.costInputs) return JSON.stringify({ error: 'cost inputs not provided by client' });
      const hours = Math.max(0, Math.min(96, Number(input.berth_wait_hours ?? 0)));
      return JSON.stringify(optimize({ ...body.costInputs, effectiveBerthWait: hours }));
    }
    default:
      return JSON.stringify({ error: `unknown tool: ${name}` });
  }
}

// ---------------------------------------------------------------------------
// SSE plumbing
// ---------------------------------------------------------------------------

function sseStart(res: ApiResponse): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });
}

function sseSend(res: ApiResponse, event: Record<string, unknown>): void {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

interface UsageTotals {
  inputTokens: number;
  outputTokens: number;
  calls: number;
}

function addUsage(totals: UsageTotals, usage: { input_tokens: number; output_tokens: number }): void {
  totals.inputTokens += usage.input_tokens;
  totals.outputTokens += usage.output_tokens;
  totals.calls += 1;
}

// ---------------------------------------------------------------------------
// Prompt building
// ---------------------------------------------------------------------------

function docsAsText(docs: DocPayload[]): string {
  if (docs.length === 0) return 'No reference documents retrieved for this question.';
  return docs
    .map((d) => `[${d.id}] ${d.title} (${d.source})\n${d.text}`)
    .join('\n\n');
}

const GOVERNANCE_RULES = `Non-negotiable rules:
- Every recommendation is ADVISORY ONLY and enters the lifecycle at PROPOSED. A human planner approves, rejects, or escalates it in the Interventions view.
- Never state or imply that any operational action has been executed, scheduled, booked, or approved.
- Use only the deterministic figures supplied in the context or returned by tools; never invent costs, inventory quantities, or metrics.
- Terminal telemetry, berth assignments, and inventory data are SIMULATED; say so when they are load-bearing.
- Write in plain prose. No markdown headers, bold, bullets, or tables -- the UI renders plain text.`;

function specialistMessages(
  key: SpecialistKey,
  body: AgentsRequestBody,
): { system: string; user: string } {
  const spec = SPECIALISTS[key];
  const docs = body.specialistDocs?.[key] ?? [];
  return {
    system: `You are the ${spec.title} for PortSentinel, the resilience control tower for Tuas Mega Port, Singapore. Your domain: ${spec.focus}.
${GOVERNANCE_RULES}`,
    user: `${body.context ?? ''}

[REFERENCE DOCUMENTS -- cite by [ID] where they support a claim]
${docsAsText(docs)}

[QUESTION]
${body.question}

Analyse strictly within your domain in at most 120 words. Use tools when you need figures. End with exactly one line: STANCE: WAIT or STANCE: REROUTE or STANCE: EXPEDITE or STANCE: NONE.`,
  };
}

function commanderPrompt(
  body: AgentsRequestBody,
  specialistOutputs: Record<SpecialistKey, string>,
): string {
  const specialistBlock = (Object.entries(specialistOutputs) as [SpecialistKey, string][])
    .map(([key, text]) => `--- ${SPECIALISTS[key].title} ---\n${text}`)
    .join('\n\n');

  return `${body.context ?? ''}

[SPECIALIST ANALYSES]
${specialistBlock}

[QUESTION]
${body.question}

Synthesise the decision recommendation. Your response MUST use exactly these nine sections, each starting with its header on its own line, in this order:
[SITUATION]
[OPERATIONAL IMPACT]
[RECOMMENDED INTERVENTION]
[ALTERNATIVE OPTIONS]
[TRADE-OFFS]
[INVENTORY IMPACT]
[CONFIDENCE]
[EVIDENCE]
[DATA LIMITATIONS]

Section rules:
- Include ALL nine headers in order, each on its own line, even when a section needs only one sentence. Never merge, rename, or skip a section.
- SITUATION through TRADE-OFFS: concise operational prose grounded in the deterministic figures; 2-4 sentences each.
- INVENTORY IMPACT: explain the deterministic safety-stock figures from the context; never alter or invent them.
- CONFIDENCE: state High, Medium, or Low with the reason (data freshness, conflicts, knowledge-base support).
- EVIDENCE: cite the reference documents inline by their bracketed id, for example [REROUTE-PB-02] -- cite at least one supplied document when any are relevant -- and name the deterministic model outputs relied on.
- DATA LIMITATIONS: name every stale, unavailable, simulated, or conflicting input that affects this recommendation.
- If the specialists disagree, say so explicitly in TRADE-OFFS and reflect it in CONFIDENCE.
- The recommendation is advisory; close RECOMMENDED INTERVENTION with the sentence "Status: proposed -- awaiting planner decision."`;
}

const COMMANDER_SYSTEM = `You are the Incident Commander for PortSentinel, synthesising specialist analyses into one decision recommendation for a human planner at Tuas Mega Port.
${GOVERNANCE_RULES}`;

// ---------------------------------------------------------------------------
// Pipeline stages
// ---------------------------------------------------------------------------

async function runTriage(client: Anthropic, question: string): Promise<'local' | 'quick' | 'full'> {
  const response = await client.messages.create({
    model: TRIAGE_MODEL,
    max_tokens: 10,
    messages: [
      {
        role: 'user',
        content: `Classify this port-operations question into exactly one routing class:
local = asks for a current metric or state value (answerable by lookup)
quick = asks for an explanation or definition (one short answer)
full = asks for a decision, recommendation, comparison, or what-if analysis

Question: "${question}"

Reply with exactly one word: local, quick, or full.`,
      },
    ],
  });
  const text = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim()
    .toLowerCase();
  if (text.includes('local')) return 'local';
  if (text.includes('full')) return 'full';
  return 'quick';
}

async function runSpecialist(
  client: Anthropic,
  key: SpecialistKey,
  body: AgentsRequestBody,
  res: ApiResponse,
  usage: UsageTotals,
): Promise<string> {
  const { system, user } = specialistMessages(key, body);
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: user }];

  // Bounded tool loop: up to 3 rounds of tool use per specialist.
  for (let round = 0; round < 4; round++) {
    const response = await client.messages.create({
      model: SPECIALIST_MODEL,
      max_tokens: 700,
      system,
      tools: TOOLS,
      messages,
    });
    addUsage(usage, response.usage);

    const toolUses = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
    );
    if (response.stop_reason !== 'tool_use' || toolUses.length === 0 || round === 3) {
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('')
        .trim();
      sseSend(res, { type: 'specialist', agent: key, text });
      return text;
    }

    messages.push({ role: 'assistant', content: response.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const toolUse of toolUses) {
      sseSend(res, { type: 'tool_call', agent: key, tool: toolUse.name, input: toolUse.input });
      const result = await executeTool(toolUse.name, toolUse.input as Record<string, unknown>, body);
      sseSend(res, {
        type: 'tool_result',
        agent: key,
        tool: toolUse.name,
        summary: result.length > 220 ? `${result.slice(0, 220)}...` : result,
      });
      results.push({ type: 'tool_result', tool_use_id: toolUse.id, content: result });
    }
    // All tool results return in a single user message.
    messages.push({ role: 'user', content: results });
  }
  return '';
}

async function streamCommander(
  client: Anthropic,
  body: AgentsRequestBody,
  specialistOutputs: Record<SpecialistKey, string>,
  res: ApiResponse,
  usage: UsageTotals,
): Promise<void> {
  const docs = body.docs ?? [];
  const content: Anthropic.ContentBlockParam[] = [
    // Citation-enabled document blocks preserve verified citations (plan 5.1).
    ...docs.map(
      (d): Anthropic.ContentBlockParam => ({
        type: 'document',
        source: { type: 'text', media_type: 'text/plain', data: `[${d.id}] ${d.text}` },
        title: `${d.id}: ${d.title} (${d.source})`,
        citations: { enabled: true },
      }),
    ),
    { type: 'text', text: commanderPrompt(body, specialistOutputs) },
  ];

  const stream = client.messages.stream({
    model: SPECIALIST_MODEL,
    max_tokens: 1600,
    system: COMMANDER_SYSTEM,
    messages: [{ role: 'user', content }],
  });

  stream.on('text', (delta) => {
    sseSend(res, { type: 'delta', text: delta });
  });

  const final = await stream.finalMessage();
  addUsage(usage, final.usage);

  const citations: { documentTitle: string; citedText: string }[] = [];
  for (const block of final.content) {
    if (block.type === 'text' && block.citations) {
      for (const citation of block.citations) {
        if (citation.type === 'char_location') {
          citations.push({
            documentTitle: citation.document_title ?? 'Untitled document',
            citedText: citation.cited_text,
          });
        }
      }
    }
  }
  sseSend(res, { type: 'citations', citations });
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const body = (req.body ?? {}) as AgentsRequestBody;
  const mode = body.mode;
  const question = String(body.question ?? '').slice(0, 2000);
  if (!question || !mode) {
    res.status(400).json({ error: 'mode and question are required' });
    return;
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    if (mode === 'triage') {
      res.status(200).json({ route: null, available: false, reason: 'not_configured' });
    } else {
      sseStart(res);
      sseSend(res, { type: 'error', reason: 'not_configured' });
      res.end();
    }
    return;
  }

  const client = new Anthropic();

  if (mode === 'triage') {
    try {
      const route = await runTriage(client, question);
      res.status(200).json({ route, available: true });
    } catch {
      res.status(200).json({ route: null, available: false, reason: 'upstream_error' });
    }
    return;
  }

  sseStart(res);
  const usage: UsageTotals = { inputTokens: 0, outputTokens: 0, calls: 0 };

  try {
    if (mode === 'quick') {
      sseSend(res, { type: 'stage', stage: 'answering' });
      const docs = body.docs ?? [];
      const stream = client.messages.stream({
        model: SPECIALIST_MODEL,
        max_tokens: 500,
        system: `You are PortSentinel's operations analyst for Tuas Mega Port. Answer the planner's question clearly in at most 150 words, grounded in the context and reference documents. Cite documents by [ID] where they support a claim.
${GOVERNANCE_RULES}`,
        messages: [
          {
            role: 'user',
            content: `${body.context ?? ''}\n\n[REFERENCE DOCUMENTS]\n${docsAsText(docs)}\n\n[QUESTION]\n${question}`,
          },
        ],
      });
      stream.on('text', (delta) => sseSend(res, { type: 'delta', text: delta }));
      const final = await stream.finalMessage();
      addUsage(usage, final.usage);
    } else {
      // Full pipeline: 4 specialists in parallel, then streaming synthesis.
      sseSend(res, { type: 'stage', stage: 'specialists' });
      const keys = Object.keys(SPECIALISTS) as SpecialistKey[];
      const outputs = await Promise.all(keys.map((key) => runSpecialist(client, key, body, res, usage)));
      const specialistOutputs = Object.fromEntries(keys.map((key, i) => [key, outputs[i] ?? ''])) as Record<
        SpecialistKey,
        string
      >;

      sseSend(res, { type: 'stage', stage: 'synthesis' });
      await streamCommander(client, body, specialistOutputs, res, usage);
    }

    sseSend(res, { type: 'usage', usage });
    sseSend(res, { type: 'done' });
  } catch {
    sseSend(res, { type: 'error', reason: 'upstream_error' });
  } finally {
    res.end();
  }
}
