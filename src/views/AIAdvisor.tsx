import { useMemo } from 'react';
import ChatInput from '../components/chat/ChatInput';
import ChatMessages from '../components/chat/ChatMessages';
import Panel, { PanelState } from '../components/Panel';
import SourceTag from '../components/SourceTag';
import { formatSGD } from '../domain/costModel';
import { assessFreshness } from '../domain/dataFreshnessGuard';
import { calcRecommendationConfidence } from '../domain/recommendationConfidence';
import { feedFreshness } from '../hooks/useFeed';
import { useAppState } from '../state/AppState';

// Plan 7.5: the Advisor pairs the shared chat thread with panels that keep
// deterministic model outputs visually separated from AI interpretation, plus
// sources, confidence, and the ops log.

function DeterministicPanel() {
  const { derived, optimizer, optionEstimates, skuImpacts } = useAppState();

  return (
    <Panel title="Deterministic model outputs" actions={<SourceTag variant="computed" />}>
      <div className="space-y-2 text-sm">
        <p className="flex justify-between">
          <span className="text-slate-500 dark:text-slate-400">Composite risk</span>
          <span className="font-medium tabular-nums">{derived.metrics.riskTotal}/100 ({derived.metrics.riskLevel})</span>
        </p>
        <p className="flex justify-between">
          <span className="text-slate-500 dark:text-slate-400">Resilience</span>
          <span className="font-medium tabular-nums">{derived.metrics.resilience}/100 ({derived.resilience.level})</span>
        </p>
        <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
          <p className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">Cost model (planning assumptions)</p>
          {(['wait', 'reroute', 'expedite'] as const).map((key) => (
            <p key={key} className="flex justify-between text-xs">
              <span className="capitalize text-slate-600 dark:text-slate-400">
                {key}
                {optimizer.best === key ? ' (cheapest viable)' : ''}
              </span>
              <span className="tabular-nums">
                {formatSGD(optionEstimates[key].totalCost)} -- day {optionEstimates[key].arrivalDay}
                {optionEstimates[key].viable ? '' : ' -- stockout'}
              </span>
            </p>
          ))}
        </div>
        <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
          <p className="mb-1 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            Safety-stock impact (top SKUs)
            <SourceTag variant="simulated" />
          </p>
          {skuImpacts.slice(0, 3).map(({ sku, impact }) => (
            <p key={sku.sku} className="flex justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400">{sku.sku}</span>
              <span className="tabular-nums">
                {impact.daysOfCoverRemaining}d cover
                {impact.expectedStockoutInDays !== null
                  ? ` -- stockout ~${impact.expectedStockoutInDays}d, +${impact.recommendedSafetyStockUnits} units`
                  : ' -- no stockout projected'}
              </span>
            </p>
          ))}
          {skuImpacts.length === 0 && <PanelState text="No SKUs linked to delayed calls." />}
        </div>
        <p className="text-[11px] text-slate-400 dark:text-slate-500">
          These values are computed by the domain models. The AI may explain them but never generates them.
        </p>
      </div>
    </Panel>
  );
}

function SourcesPanel() {
  const { chat } = useAppState();
  const lastAnswered = [...chat.messages].reverse().find((m) => m.role === 'assistant' && m.status === 'done');

  return (
    <Panel title="Sources for the last answer">
      {!lastAnswered || (lastAnswered.retrievedDocs ?? []).length === 0 ? (
        <PanelState text="No retrieval yet. Local lookups answer without documents." />
      ) : (
        <div className="space-y-2 text-xs">
          <ul className="space-y-1">
            {(lastAnswered.retrievedDocs ?? []).map((doc) => (
              <li key={doc.id} className="flex justify-between gap-2">
                <span className={lastAnswered.citedIds?.includes(doc.id) ? 'font-medium' : 'text-slate-500 dark:text-slate-400'}>
                  [{doc.id}] {doc.title}
                  {lastAnswered.citedIds?.includes(doc.id) ? ' -- cited' : ''}
                </span>
                <span className="tabular-nums text-slate-400">{doc.score.toFixed(1)}</span>
              </li>
            ))}
          </ul>
          {(lastAnswered.citations ?? []).length > 0 && (
            <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
              <p className="mb-1 font-medium text-slate-500 dark:text-slate-400">Verified citations (API-checked quotes)</p>
              <ul className="space-y-1">
                {(lastAnswered.citations ?? []).slice(0, 5).map((citation, i) => (
                  <li key={i} className="text-slate-600 dark:text-slate-400">
                    "{citation.citedText.length > 140 ? `${citation.citedText.slice(0, 140)}...` : citation.citedText}"
                    <span className="text-slate-400"> -- {citation.documentTitle}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

function ConfidencePanel() {
  const { weather, disruptionsFeed, mpaFreshness, derived, chat } = useAppState();
  const report = useMemo(
    () =>
      assessFreshness([
        feedFreshness('Simulated weather model', weather, 30),
        feedFreshness('Simulated disruption events', disruptionsFeed, 60),
        mpaFreshness,
      ]),
    [weather, disruptionsFeed, mpaFreshness],
  );
  const lastAnswered = [...chat.messages].reverse().find((m) => m.role === 'assistant' && m.status === 'done');
  const confidence = useMemo(
    () =>
      calcRecommendationConfidence({
        staleSources: report.staleCount,
        unavailableSources: report.unavailableCount,
        disagreements: (lastAnswered?.disagreement ? 1 : 0) + (derived.conflictFlags.length > 0 ? 1 : 0),
        evidenceCount: lastAnswered?.citedIds?.length ?? (lastAnswered?.retrievedDocs?.length ?? 0),
      }),
    [report, lastAnswered, derived.conflictFlags.length],
  );

  return (
    <Panel title="Confidence and freshness" actions={<SourceTag variant="computed" />}>
      <p className="text-sm font-medium tabular-nums">
        {confidence.score}/100 ({confidence.level})
      </p>
      <ul className="mt-1 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
        {confidence.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
      {report.warnings.length > 0 && (
        <ul className="mt-2 space-y-0.5 border-t border-amber-200 pt-2 text-xs text-amber-700 dark:border-amber-800 dark:text-amber-400">
          {report.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function OpsPanel() {
  const { chat } = useAppState();
  const totals = chat.messages.reduce(
    (acc, m) => ({
      calls: acc.calls + (m.usage?.calls ?? 0),
      tokens: acc.tokens + (m.usage?.inputTokens ?? 0) + (m.usage?.outputTokens ?? 0),
    }),
    { calls: 0, tokens: 0 },
  );

  return (
    <Panel title="Ops log (routing and cost)">
      {chat.opsLog.length === 0 ? (
        <PanelState text="No questions yet this session." />
      ) : (
        <div className="space-y-1 text-xs">
          {chat.opsLog.slice(-8).map((entry) => (
            <p key={entry.at} className="flex justify-between gap-2">
              <span className="truncate text-slate-600 dark:text-slate-400" title={entry.question}>
                {entry.question}
              </span>
              <span className="shrink-0 tabular-nums text-slate-500">
                {entry.route} -- {entry.aiCalls} call{entry.aiCalls === 1 ? '' : 's'}
              </span>
            </p>
          ))}
          <p className="border-t border-slate-200 pt-1 text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Session totals: {totals.calls} AI calls, {totals.tokens.toLocaleString()} tokens
          </p>
        </div>
      )}
    </Panel>
  );
}

export default function AIAdvisor() {
  const { chat } = useAppState();

  return (
    <div className="mx-auto flex max-w-7xl 2xl:max-w-none flex-col gap-4 xl:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Duty-planner decision support for Sealink Asia Logistics at Tuas Mega Port -- advisory only; every action
          requires human approval.
        </p>
        <Panel title="Advisor conversation" className="flex min-h-[60vh] flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="max-h-[62vh] min-h-0 flex-1 overflow-y-auto pr-1">
              <ChatMessages messages={chat.messages} />
            </div>
            <ChatInput />
          </div>
        </Panel>
      </div>
      <aside className="w-full shrink-0 space-y-4 xl:w-96 2xl:w-[28rem]">
        <DeterministicPanel />
        <ConfidencePanel />
        <SourcesPanel />
        <OpsPanel />
      </aside>
    </div>
  );
}
