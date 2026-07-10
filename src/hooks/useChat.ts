import { useCallback, useRef, useState } from 'react';
import { extractCitedIds, stripInvalidCitations } from '../domain/citations';
import { answerLocally } from '../domain/localAnswers';
import { parseAgentSections } from '../domain/responseParser';
import { retrieve, isWeakRetrieval } from '../domain/retriever';
import { classifyQuestion } from '../domain/router';
import { detectDisagreement } from '../domain/stance';
import type { LocalAnswerInputs } from '../domain/localAnswers';
import type { CostModelInputs } from '../domain/costModel';
import type { RetrievedDoc } from '../domain/retriever';
import type { AgentSections, KBDomain, Route, ScenarioContext } from '../domain/types';
import type { VerifiedCitation } from '../domain/citations';

// Shared chat pipeline (plan 4.1): triage -> local answer (0 AI calls) or
// SSE-streamed quick/full pipeline. One instance lives in the AppState
// provider so the drawer and the AI Advisor share continuous history.
// send() reads app state through a ref at call time, so it can never capture
// stale scenario values (hard constraint 1).

export interface ToolCallLogEntry {
  kind: 'call' | 'result';
  agent: string;
  tool: string;
  detail: string;
}

export interface ChatUsage {
  inputTokens: number;
  outputTokens: number;
  calls: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  status: 'pending' | 'streaming' | 'done' | 'error';
  route?: Route;
  routeReason?: string;
  routeMethod?: 'rules' | 'fallback' | 'default';
  stage?: string;
  errorReason?: string;
  aiCalls: number;
  sections?: AgentSections | null;
  specialists?: Record<string, string>;
  disagreement?: string | null;
  toolCalls?: ToolCallLogEntry[];
  citations?: VerifiedCitation[];
  citedIds?: string[];
  retrievedDocs?: { id: string; title: string; source: string; score: number }[];
  retrievalWeak?: boolean;
  usage?: ChatUsage;
  // Scenario active when the answer was produced (assistant messages only).
  scenarioContext?: ScenarioContext;
}

export interface OpsLogEntry {
  at: string;
  question: string;
  route: Route;
  method: string;
  aiCalls: number;
  tokens: number;
}

// The provider supplies current app state on demand; everything the server
// needs rides in the request body so handlers stay stateless.
export interface ChatRequestSnapshot {
  contextWithRetrieval: (retrievedCount: number, retrievalWeak: boolean) => string;
  costInputs: CostModelInputs;
  metricsSnapshot: Record<string, unknown>;
  localInputs: LocalAnswerInputs;
}

const SPECIALIST_DOMAINS: Record<string, KBDomain[]> = {
  portOps: ['port'],
  maritime: ['maritime'],
  inventory: ['inventory'],
  costService: ['cost'],
};

function docPayload(docs: RetrievedDoc[]): { id: string; title: string; source: string; text: string }[] {
  return docs.map((d) => ({ id: d.id, title: d.title, source: d.source, text: d.text }));
}

let messageCounter = 0;
function nextId(role: string): string {
  messageCounter += 1;
  return `${role}-${Date.now()}-${messageCounter}`;
}

export function useChat(getSnapshot: () => ChatRequestSnapshot) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [opsLog, setOpsLog] = useState<OpsLogEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const getSnapshotRef = useRef(getSnapshot);
  getSnapshotRef.current = getSnapshot;

  const patchMessage = useCallback((id: string, patch: Partial<ChatMessage> | ((m: ChatMessage) => Partial<ChatMessage>)) => {
    setMessages((current) =>
      current.map((m) => (m.id === id ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) } : m)),
    );
  }, []);

  const logRoute = useCallback((question: string, route: Route, method: string, aiCalls: number, tokens: number) => {
    setOpsLog((current) => [
      ...current.slice(-49),
      { at: new Date().toISOString(), question, route, method, aiCalls, tokens },
    ]);
  }, []);

  const send = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim();
      if (!question || busy) return;
      setBusy(true);

      const userId = nextId('user');
      const assistantId = nextId('assistant');
      setMessages((current) => [
        ...current,
        { id: userId, role: 'user', text: question, status: 'done', aiCalls: 0 },
        { id: assistantId, role: 'assistant', text: '', status: 'pending', aiCalls: 0 },
      ]);

      try {
        const snapshot = getSnapshotRef.current();
        patchMessage(assistantId, {
          scenarioContext: { name: snapshot.localInputs.scenarioName, live: snapshot.localInputs.liveMode === true },
        });

        // 1. Triage: deterministic rules first, Haiku fallback only if needed.
        let route: Route;
        let method: 'rules' | 'fallback' | 'default';
        let reason: string;
        const decision = classifyQuestion(question);
        if (decision) {
          ({ route, method, reason } = decision);
        } else {
          method = 'fallback';
          reason = 'rules abstained; Haiku triage';
          try {
            const triage = await fetch('/api/agents', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ mode: 'triage', question }),
            }).then((r) => (r.ok ? (r.json() as Promise<{ route: Route | null }>) : Promise.reject(new Error(String(r.status)))));
            route = triage.route ?? 'quick';
            if (!triage.route) {
              method = 'default';
              reason = 'triage unavailable; defaulted to quick';
            }
          } catch {
            route = 'quick';
            method = 'default';
            reason = 'triage unavailable; defaulted to quick';
          }
        }
        patchMessage(assistantId, { route, routeMethod: method, routeReason: reason });

        // 2. Local route: deterministic answer, zero AI calls.
        if (route === 'local') {
          const text = answerLocally(question, snapshot.localInputs);
          patchMessage(assistantId, { text, status: 'done', aiCalls: 0 });
          logRoute(question, 'local', method, method === 'fallback' ? 1 : 0, 0);
          return;
        }

        // 3. Retrieval (client-side, deterministic).
        const commanderDocs = retrieve(question, { k: 4 });
        const retrievalWeak = isWeakRetrieval(commanderDocs);
        const context = snapshot.contextWithRetrieval(commanderDocs.length, retrievalWeak);
        const validIds = new Set(commanderDocs.map((d) => d.id));

        const payload: Record<string, unknown> = {
          mode: route,
          question,
          context,
          docs: docPayload(commanderDocs),
          costInputs: snapshot.costInputs,
          metricsSnapshot: snapshot.metricsSnapshot,
        };
        if (route === 'full') {
          const specialistDocs: Record<string, unknown> = {};
          for (const [agent, domains] of Object.entries(SPECIALIST_DOMAINS)) {
            const docs = retrieve(question, { domains, k: 3 });
            for (const d of docs) validIds.add(d.id);
            specialistDocs[agent] = docPayload(docs);
          }
          payload.specialistDocs = specialistDocs;
        }

        patchMessage(assistantId, {
          status: 'streaming',
          retrievalWeak,
          retrievedDocs: commanderDocs.map((d) => ({ id: d.id, title: d.title, source: d.source, score: d.score })),
        });

        // 4. Stream the pipeline over SSE.
        const response = await fetch('/api/agents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!response.ok || !response.body) throw new Error(`agents ${response.status}`);

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let text = '';
        let usage: ChatUsage | undefined;
        let citations: VerifiedCitation[] = [];
        const specialists: Record<string, string> = {};
        let failed: string | null = null;

        const handleEvent = (event: Record<string, unknown>) => {
          switch (event.type) {
            case 'stage':
              patchMessage(assistantId, { stage: String(event.stage) });
              break;
            case 'tool_call':
              patchMessage(assistantId, (m) => ({
                toolCalls: [
                  ...(m.toolCalls ?? []),
                  { kind: 'call', agent: String(event.agent), tool: String(event.tool), detail: JSON.stringify(event.input ?? {}) },
                ],
              }));
              break;
            case 'tool_result':
              patchMessage(assistantId, (m) => ({
                toolCalls: [
                  ...(m.toolCalls ?? []),
                  { kind: 'result', agent: String(event.agent), tool: String(event.tool), detail: String(event.summary ?? '') },
                ],
              }));
              break;
            case 'specialist':
              specialists[String(event.agent)] = String(event.text ?? '');
              patchMessage(assistantId, { specialists: { ...specialists } });
              break;
            case 'delta':
              text += String(event.text ?? '');
              patchMessage(assistantId, { text });
              break;
            case 'citations':
              citations = (event.citations as VerifiedCitation[]) ?? [];
              break;
            case 'usage':
              usage = event.usage as ChatUsage;
              break;
            case 'error':
              failed = String(event.reason ?? 'upstream_error');
              break;
            default:
              break;
          }
        };

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let separator = buffer.indexOf('\n\n');
          while (separator !== -1) {
            const chunk = buffer.slice(0, separator).trim();
            buffer = buffer.slice(separator + 2);
            if (chunk.startsWith('data: ')) {
              try {
                handleEvent(JSON.parse(chunk.slice(6)) as Record<string, unknown>);
              } catch {
                // Malformed frame -- skip.
              }
            }
            separator = buffer.indexOf('\n\n');
          }
        }

        if (failed) {
          patchMessage(assistantId, { status: 'error', errorReason: failed });
          return;
        }

        // 5. Finalise: citation hygiene, structure parsing, disagreement.
        const cleaned = stripInvalidCitations(text, validIds);
        const sections = route === 'full' ? parseAgentSections(cleaned) : null;
        const disagreement = route === 'full' ? detectDisagreement(specialists) : null;
        // Cited ids come from inline [ID] markers and from the verified
        // citations API (document titles are formatted "ID: title (source)").
        const citedIds = new Set(extractCitedIds(cleaned, validIds));
        for (const citation of citations) {
          const id = citation.documentTitle.split(':')[0]?.trim();
          if (id && validIds.has(id)) citedIds.add(id);
        }
        patchMessage(assistantId, {
          text: cleaned,
          status: 'done',
          sections,
          disagreement,
          citations,
          citedIds: [...citedIds],
          usage,
          aiCalls: usage?.calls ?? 0,
        });
        logRoute(question, route, method, usage?.calls ?? 0, (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0));
      } catch {
        patchMessage(assistantId, { status: 'error', errorReason: 'request_failed' });
      } finally {
        setBusy(false);
      }
    },
    [busy, patchMessage, logRoute],
  );

  return { messages, send, busy, opsLog };
}
