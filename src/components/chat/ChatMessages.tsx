import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Loader2, Wrench } from 'lucide-react';
import DecisionStructure from './DecisionStructure';
import RouteBadge from './RouteBadge';
import { scenarioContextLabel } from '../../domain/decisions';
import { isDecisionStructured } from '../../domain/responseParser';
import { SPECIALIST_NAMES } from '../../domain/stance';
import type { ChatMessage } from '../../hooks/useChat';

// Compact tool-call activity log (plan 6: supporting transparency feature).
function ToolCallLog({ message }: { message: ChatMessage }) {
  const [open, setOpen] = useState(false);
  const calls = message.toolCalls ?? [];
  if (calls.length === 0) return null;
  const callCount = calls.filter((c) => c.kind === 'call').length;

  return (
    <div className="mt-1.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
      >
        {open ? <ChevronDown className="h-3 w-3" aria-hidden="true" /> : <ChevronRight className="h-3 w-3" aria-hidden="true" />}
        <Wrench className="h-3 w-3" aria-hidden="true" />
        {callCount} tool call{callCount === 1 ? '' : 's'} across specialists
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 border-l-2 border-slate-200 pl-2 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
          {calls.map((call, i) => (
            <li key={i} className="truncate" title={call.detail}>
              {call.kind === 'call'
                ? `${SPECIALIST_NAMES[call.agent] ?? call.agent} called ${call.tool}(${call.detail})`
                : `${call.tool} returned: ${call.detail}`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AssistantBody({ message, compact }: { message: ChatMessage; compact: boolean }) {
  if (message.status === 'error') {
    return (
      <p className="text-sm text-red-700 dark:text-red-400">
        {message.errorReason === 'not_configured'
          ? 'AI pipeline unavailable: no API key configured. Deterministic lookups still work.'
          : 'The AI pipeline failed for this question. Deterministic values on the dashboards are unaffected; try again.'}
      </p>
    );
  }
  if (message.status === 'pending') {
    return (
      <p role="status" className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Routing...
      </p>
    );
  }

  const structured = !compact && message.status === 'done' && message.sections && isDecisionStructured(message.sections);

  return (
    <div>
      {message.status === 'streaming' && (
        <p role="status" className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          {message.stage === 'specialists' ? 'Specialists analysing (tool use in progress)...' : message.stage === 'synthesis' ? 'Commander synthesising...' : 'Working...'}
        </p>
      )}
      {message.retrievalWeak && (
        <p className="mb-1 text-[11px] text-amber-700 dark:text-amber-400">
          Weak knowledge-base support for this question; confidence is reduced.
        </p>
      )}
      {structured && message.sections ? (
        <DecisionStructure sections={message.sections} disagreement={message.disagreement ?? null} />
      ) : (
        <p className="whitespace-pre-wrap text-sm">{message.text || '...'}</p>
      )}
      <ToolCallLog message={message} />
    </div>
  );
}

export default function ChatMessages({ messages, compact = false }: { messages: ChatMessage[]; compact?: boolean }) {
  const endRef = useRef<HTMLDivElement | null>(null);
  const lastMessage = messages[messages.length - 1];
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, lastMessage?.text, lastMessage?.status]);

  if (messages.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
        Ask about current state (0 AI calls), an explanation, or a decision. History is shared between this drawer and the AI Advisor.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {messages.map((message) =>
        message.role === 'user' ? (
          <div key={message.id} className="ml-8 rounded-lg bg-slate-900 px-3 py-2 text-sm text-white dark:bg-slate-100 dark:text-slate-900">
            {message.text}
          </div>
        ) : (
          <div key={message.id} className="mr-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
            {(message.route || message.scenarioContext) && (
              <div className="mb-1 flex items-center gap-1.5">
                {message.route && <RouteBadge route={message.route} method={message.routeMethod} />}
                {scenarioContextLabel(message.scenarioContext) && (
                  <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {scenarioContextLabel(message.scenarioContext)}
                  </span>
                )}
              </div>
            )}
            <AssistantBody message={message} compact={compact} />
          </div>
        ),
      )}
      <div ref={endRef} />
    </div>
  );
}
