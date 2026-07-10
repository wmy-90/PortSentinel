import { useMemo, useState } from 'react';
import { BadgeCheck, TriangleAlert } from 'lucide-react';
import Panel, { PanelState } from '../components/Panel';
import SourceTag from '../components/SourceTag';
import { nextStatuses } from '../domain/approvalGuard';
import { formatSGD } from '../domain/costModel';
import { scenarioContextLabel } from '../domain/decisions';
import { assessFreshness } from '../domain/dataFreshnessGuard';
import { buildInterventionQueue } from '../domain/interventionQueue';
import { feedFreshness } from '../hooks/useFeed';
import { useAppState } from '../state/AppState';
import type { QueueItem } from '../domain/interventionQueue';
import type { ApprovalStatus, DataFreshness, InterventionDecision, RiskLevel } from '../domain/types';

const SEVERITY_CLASSES: Record<RiskLevel, string> = {
  Low: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300',
  Medium: 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-300',
  High: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300',
  Critical: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
};

const STATUS_LABELS: Record<ApprovalStatus, string> = {
  proposed: 'Proposed',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  escalated: 'Escalated',
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
      <p className="text-xs">{value}</p>
    </div>
  );
}

interface CardProps {
  item: QueueItem;
  decision: InterventionDecision | null;
  freshness: DataFreshness[];
  conflictFlags: string[];
}

function InterventionCard({ item, decision, freshness, conflictFlags }: CardProps) {
  const { proposeDecision, transitionDecision, derived, scenario } = useAppState();
  const scenarioContext = { name: scenario.active.name, live: scenario.active.liveMode === true };
  const [expanded, setExpanded] = useState(false);
  const [compare, setCompare] = useState(false);
  const [rationale, setRationale] = useState('');
  const [reviewer, setReviewer] = useState('Duty Planner');
  const [confirmOverride, setConfirmOverride] = useState(false);

  const report = useMemo(() => assessFreshness(freshness), [freshness]);
  const approvalWarnings = [...report.warnings, ...conflictFlags.map((f) => `Data conflict: ${f}`)];
  const needsWarning = approvalWarnings.length > 0;
  const alert = item.alert;
  const status = decision?.status ?? 'proposed';
  const terminal = decision !== null && nextStatuses(decision.status).length === 0;

  function startReview() {
    const created = proposeDecision({
      alertId: alert.id,
      optionId: item.recommended?.id ?? 'none',
      reviewer,
      rationale: 'Review opened',
      evidence: [alert.trigger, ...(item.recommended ? [`Recommended: ${item.recommended.action} (${formatSGD(item.recommended.costSGD)})`] : [])],
      dataFreshness: freshness,
      aiConfidencePct: alert.confidencePct,
      deterministicOutputs: {
        riskTotal: derived.metrics.riskTotal,
        resilience: derived.metrics.resilience,
        recommendedCostSGD: item.recommended?.costSGD ?? 0,
        recommendedDelayHours: item.recommended?.delayImpactHours ?? 0,
      },
      scenarioContext,
    });
    transitionDecision(created.id, 'under_review', { reviewer });
  }

  function decide(to: ApprovalStatus, extraRationale?: string) {
    if (!decision) return;
    transitionDecision(decision.id, to, {
      reviewer,
      rationale: extraRationale ?? (rationale.trim() || `${STATUS_LABELS[to]} without further comment`),
    });
    setRationale('');
    setConfirmOverride(false);
  }

  function requestAlternative() {
    if (!decision) return;
    const alternative =
      item.options.find((o) => o.feasible && o.id !== decision.optionId) ??
      item.options.find((o) => o.id !== decision.optionId);
    transitionDecision(decision.id, 'rejected', {
      reviewer,
      rationale: `Alternative requested${alternative ? `: ${alternative.action}` : ''}`,
    });
    if (alternative) {
      proposeDecision({
        alertId: alert.id,
        optionId: alternative.id,
        reviewer,
        rationale: `Proposed as alternative to ${decision.optionId}`,
        evidence: [alert.trigger, `${alternative.action} (${formatSGD(alternative.costSGD)}, score ${alternative.score})`],
        dataFreshness: freshness,
        aiConfidencePct: alert.confidencePct,
        deterministicOutputs: {
          riskTotal: derived.metrics.riskTotal,
          resilience: derived.metrics.resilience,
          recommendedCostSGD: alternative.costSGD,
          recommendedDelayHours: alternative.delayImpactHours,
        },
        scenarioContext,
      });
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">{alert.title}</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{alert.trigger}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${SEVERITY_CLASSES[alert.severity]}`}>{alert.severity}</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {STATUS_LABELS[status]}
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <Field label="Probability" value={`${alert.probabilityPct}%`} />
        <Field
          label="Predicted start"
          value={new Date(alert.predictedStart).toLocaleString('en-SG', { dateStyle: 'short', timeStyle: 'short' })}
        />
        <Field label="Affected vessels" value={alert.affectedVessels.length > 0 ? alert.affectedVessels.join(', ') : 'None'} />
        <Field label="Affected containers" value={alert.affectedContainers.toLocaleString()} />
        <Field label="Cargo risk" value={item.primaryRow ? `${item.primaryRow.cargoRisk.total}/100 (${item.primaryRow.cargoRisk.level})` : 'N/A'} />
        <Field label="Inventory impact" value={item.inventorySummary} />
        <Field label="Estimated cost" value={item.recommended ? formatSGD(item.recommended.costSGD) : 'N/A'} />
        <Field label="AI confidence" value={`${alert.confidencePct}%`} />
      </div>

      {item.recommended && (
        <p className="mt-3 flex items-start gap-1.5 text-sm">
          <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>
            <span className="font-medium">{item.recommended.action}</span>
            <span className="text-slate-500 dark:text-slate-400"> -- advisory only until a decision is recorded</span>
            <SourceTag variant="computed" className="ml-2" />
          </span>
        </p>
      )}

      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>
          Data freshness:{' '}
          {report.canApproveWithoutWarning && conflictFlags.length === 0
            ? 'all sources fresh'
            : `${approvalWarnings.length} warning${approvalWarnings.length === 1 ? '' : 's'}`}
        </span>
        <div className="flex gap-2">
          <button type="button" onClick={() => setExpanded((e) => !e)} className="font-medium hover:text-slate-900 dark:hover:text-slate-100">
            {expanded ? 'Hide impact' : 'Review impact'}
          </button>
          <button type="button" onClick={() => setCompare((c) => !c)} className="font-medium hover:text-slate-900 dark:hover:text-slate-100">
            {compare ? 'Hide options' : 'Compare options'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-2 space-y-1 rounded-md bg-slate-50 p-2 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
          <p>Predicted delay for primary vessel: {item.primaryRow ? `${item.primaryRow.predictedDelayHours}h` : 'N/A'}</p>
          <p>{item.inventorySummary}</p>
          {approvalWarnings.map((warning) => (
            <p key={warning} className="text-amber-700 dark:text-amber-400">
              {warning}
            </p>
          ))}
        </div>
      )}

      {compare && (
        <table className="mt-2 w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-700 dark:text-slate-400">
              <th className="py-1 font-medium">Option</th>
              <th className="py-1 text-right font-medium">Cost</th>
              <th className="py-1 text-right font-medium">Delay</th>
              <th className="py-1 text-right font-medium">Cargo risk</th>
              <th className="py-1 text-right font-medium">Score</th>
            </tr>
          </thead>
          <tbody>
            {item.options.map((option) => (
              <tr key={option.id} className="border-b border-slate-100 dark:border-slate-800">
                <td className="py-1">
                  {option.action}
                  {option.isRecommended ? ' (recommended)' : ''}
                  {!option.feasible ? ' (infeasible)' : ''}
                </td>
                <td className="py-1 text-right tabular-nums">{formatSGD(option.costSGD)}</td>
                <td className="py-1 text-right tabular-nums">{option.delayImpactHours}h</td>
                <td className="py-1 text-right tabular-nums">{option.cargoRiskScore}</td>
                <td className="py-1 text-right tabular-nums">{option.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
        {decision === null || terminal ? (
          <div className="flex items-center justify-between gap-2">
            {terminal && decision && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {STATUS_LABELS[decision.status]} by {decision.reviewer} -- {decision.rationale}
              </p>
            )}
            <button
              type="button"
              onClick={startReview}
              className="ml-auto rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900"
            >
              {terminal ? 'Reopen review (new decision)' : 'Start review'}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={reviewer}
                onChange={(e) => setReviewer(e.target.value)}
                aria-label="Reviewer name"
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs sm:w-40 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="text"
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Planner rationale (recorded in the audit trail)"
                aria-label="Decision rationale"
                className="w-full flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {needsWarning && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-2 dark:border-amber-700 dark:bg-amber-950" role="alert">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Warning: underlying data is stale, unavailable, or conflicting
                </p>
                <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-amber-700 dark:text-amber-400">
                  {approvalWarnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
                <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                  <input type="checkbox" checked={confirmOverride} onChange={(e) => setConfirmOverride(e.target.checked)} />
                  I have reviewed these warnings and still want to approve
                </label>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={needsWarning && !confirmOverride}
                onClick={() => decide('approved')}
                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
              >
                Approve
              </button>
              <button type="button" onClick={() => decide('rejected')} className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white">
                Reject
              </button>
              <button type="button" onClick={requestAlternative} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700">
                Request alternative
              </button>
              <button
                type="button"
                onClick={() => decide('escalated', rationale.trim() || 'Escalated to supervisor')}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
              >
                Escalate
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Plan 7.4: persistent decision queue with the strict approval lifecycle
// (proposed -> under_review -> approved | rejected | escalated), freshness
// warnings before approval, and the persisted audit history.
export default function Interventions() {
  const { derived, rows, scenario, skuImpacts, now, decisions, weather, disruptionsFeed, mpaFreshness } = useAppState();

  const queue = useMemo(
    () => buildInterventionQueue({ derived, rows, scenario: scenario.active, skuImpacts, now }),
    [derived, rows, scenario.active, skuImpacts, now],
  );
  const freshness = useMemo(
    () => [
      feedFreshness('Simulated weather model', weather, 30),
      feedFreshness('Simulated disruption events', disruptionsFeed, 60),
      mpaFreshness,
    ],
    [weather, disruptionsFeed, mpaFreshness],
  );

  const latestByAlert = useMemo(() => {
    const map = new Map<string, InterventionDecision>();
    for (const decision of decisions) map.set(decision.alertId, decision);
    return map;
  }, [decisions]);

  return (
    <div className="mx-auto flex max-w-7xl 2xl:max-w-none flex-col gap-4 xl:flex-row">
      <div className="min-w-0 flex-1 space-y-3">
        {queue.length === 0 ? (
          <Panel title="Decision queue">
            <PanelState text="No active alerts for the current state. Load a scenario or raise the sliders on Overview to generate interventions." />
          </Panel>
        ) : (
          queue.map((item) => (
            <InterventionCard
              key={item.alert.id}
              item={item}
              decision={latestByAlert.get(item.alert.id) ?? null}
              freshness={freshness}
              conflictFlags={derived.conflictFlags}
            />
          ))
        )}
      </div>

      <aside className="w-full shrink-0 xl:w-96 2xl:w-[28rem]">
        <Panel title="Decision audit history" actions={<span className="text-xs text-slate-500 dark:text-slate-400">persisted locally</span>}>
          {decisions.length === 0 ? (
            <PanelState text="No decisions recorded yet. Approvals, rejections, and escalations persist across refresh." />
          ) : (
            <ul className="space-y-2">
              {[...decisions]
                .reverse()
                .slice(0, 12)
                .map((decision) => (
                  <li key={decision.id} className="rounded-md border border-slate-200 p-2 text-xs dark:border-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium">{decision.optionId}</span>
                        {scenarioContextLabel(decision.scenarioContext) && (
                          <span className="shrink-0 rounded bg-slate-100 px-1 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {scenarioContextLabel(decision.scenarioContext)}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 uppercase tracking-wide text-slate-500">{STATUS_LABELS[decision.status]}</span>
                    </div>
                    <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                      {decision.alertId} -- {decision.reviewer} --{' '}
                      {new Date(decision.decidedAt).toLocaleString('en-SG', { dateStyle: 'short', timeStyle: 'short' })}
                    </p>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-400">{decision.rationale}</p>
                  </li>
                ))}
            </ul>
          )}
        </Panel>
      </aside>
    </div>
  );
}
