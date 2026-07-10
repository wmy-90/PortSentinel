import { useMemo } from 'react';
import { BadgeCheck } from 'lucide-react';
import SourceTag from '../SourceTag';
import { INVENTORY_SKUS } from '../../data/cargoInventory';
import { formatSGD } from '../../domain/costModel';
import { assessFreshness } from '../../domain/dataFreshnessGuard';
import { calcRecommendationConfidence } from '../../domain/recommendationConfidence';
import { buildVesselInterventions } from '../../domain/vesselOps';
import { feedFreshness } from '../../hooks/useFeed';
import { useAppState } from '../../state/AppState';
import type { VesselOpsRow } from '../../domain/vesselOps';
import type { SourceVariant } from '../SourceTag';

function Section({ title, source, children }: { title: string; source: SourceVariant; children: React.ReactNode }) {
  return (
    <div className="border-b border-slate-200 py-3 last:border-b-0 dark:border-slate-800">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</p>
        <SourceTag variant={source} />
      </div>
      <div className="mt-1.5 space-y-1 text-sm">{children}</div>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex justify-between gap-3">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="text-right font-medium tabular-nums">{value}</span>
    </p>
  );
}

// Right-side vessel inspector (plan 7.2). Every section carries its own
// provenance: simulated position/schedule/cargo, computed
// delay/risk/intervention figures.
export default function VesselInspector({ row }: { row: VesselOpsRow }) {
  const { scenario, derived, weather, disruptionsFeed, mpaFreshness } = useAppState();
  const call = row.call;

  const skus = useMemo(() => INVENTORY_SKUS.filter((s) => s.linkedVesselCallId === call.id), [call.id]);

  const interventions = useMemo(
    () =>
      buildVesselInterventions(row, {
        inventoryDays: derived.effectiveInputs.inventoryDays,
        weatherRisk: derived.effectiveInputs.weatherRisk,
        rerouteCost: scenario.active.rerouteCost,
        alternatePort: scenario.active.alternatePort,
      }),
    [row, derived.effectiveInputs, scenario.active.rerouteCost, scenario.active.alternatePort],
  );
  const recommended = interventions.find((i) => i.isRecommended) ?? null;

  const freshness = useMemo(
    () => [
      feedFreshness('Simulated weather model', weather, 30),
      feedFreshness('Simulated disruption events', disruptionsFeed, 60),
      mpaFreshness,
    ],
    [weather, disruptionsFeed, mpaFreshness],
  );
  const report = useMemo(() => assessFreshness(freshness), [freshness]);

  const evidence = useMemo(() => {
    const lines = [
      `Predicted delay ${row.predictedDelayHours}h (recorded ${call.delayHours}h + effective berth wait)`,
      `Cargo exposure ${row.cargoRisk.total}/100 (${row.cargoRisk.level})`,
      ...derived.conflictFlags.filter((f) => f.includes(call.vesselName) || (call.assignedBerth !== null && f.includes(call.assignedBerth))),
    ];
    if (skus.length > 0) lines.push(`${skus.length} downstream SKU${skus.length > 1 ? 's' : ''} linked to this call`);
    return lines;
  }, [row, call, derived.conflictFlags, skus]);

  const confidence = useMemo(
    () =>
      calcRecommendationConfidence({
        staleSources: report.staleCount,
        unavailableSources: report.unavailableCount,
        disagreements: derived.conflictFlags.length > 0 ? 1 : 0,
        evidenceCount: evidence.length,
      }),
    [report, derived.conflictFlags.length, evidence.length],
  );

  const sheltered = call.status === 'berthed' || call.status === 'departed';

  return (
    <div className="text-sm">
      <div className="pb-2">
        <h3 className="text-base font-semibold">{call.vesselName}</h3>
        <p className="text-xs capitalize text-slate-500 dark:text-slate-400">
          {call.status} -- priority {call.priority}
        </p>
      </div>

      <Section title="Current position" source="simulated">
        {row.livePosition ? (
          <>
            <Line label="Position" value={`${row.livePosition.lat.toFixed(4)}, ${row.livePosition.lon.toFixed(4)}`} />
            <Line label="Speed" value={`${row.livePosition.sog.toFixed(1)} kn`} />
            <Line label="Zone" value={row.livePosition.location} />
          </>
        ) : (
          <p className="text-slate-500 dark:text-slate-400">
            Not currently placed by the vessel simulation; showing scheduled call data only.
          </p>
        )}
      </Section>

      <Section title="Berth and schedule" source="simulated">
        <Line label="Assigned berth" value={call.assignedBerth ?? 'Unassigned'} />
        <Line label="ETA" value={new Date(call.eta).toLocaleString('en-SG', { dateStyle: 'medium', timeStyle: 'short' })} />
        <Line label="ETD" value={new Date(call.etd).toLocaleString('en-SG', { dateStyle: 'medium', timeStyle: 'short' })} />
      </Section>

      <Section title="Cargo profile" source="simulated">
        <Line label="Containers" value={call.cargo.containers.toLocaleString()} />
        <Line label="Reefers" value={call.cargo.reefers.toLocaleString()} />
        <Line label="Medical containers" value={call.cargo.medicalContainers.toLocaleString()} />
        <Line label="Urgency" value={call.cargo.urgency} />
      </Section>

      <Section title="Predicted delay" source="computed">
        <Line label="Total predicted" value={`${row.predictedDelayHours}h`} />
        <Line label="Cargo risk" value={`${row.cargoRisk.total}/100 (${row.cargoRisk.level})`} />
      </Section>

      <Section title="Weather exposure" source="simulated">
        <Line label="Effective risk" value={derived.effectiveInputs.weatherRisk} />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {sheltered ? 'Alongside berth; sheltered from strait conditions.' : 'At anchorage or on approach; exposed to strait conditions.'}
        </p>
      </Section>

      <Section title="Inventory dependency" source="simulated">
        <Line label="Dependency" value={call.cargo.inventoryDependency} />
        {skus.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No downstream SKUs linked to this call.</p>
        ) : (
          skus.map((sku) => (
            <Line
              key={sku.sku}
              label={sku.sku}
              value={`${(sku.currentInventoryUnits / sku.avgDailyDemandUnits).toFixed(1)}d cover`}
            />
          ))
        )}
      </Section>

      <Section title="Recommended intervention" source="computed">
        {recommended ? (
          <p className="flex items-start gap-1.5 font-medium">
            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {recommended.action} ({formatSGD(recommended.costSGD)})
          </p>
        ) : (
          <p className="text-amber-700 dark:text-amber-400">No feasible option avoids a stockout; escalate to a planner.</p>
        )}
        <ul className="mt-1 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
          {interventions.map((option) => (
            <li key={option.id} className="flex justify-between gap-2">
              <span>
                {option.action}
                {!option.feasible ? ' (infeasible)' : ''}
              </span>
              <span className="tabular-nums">
                score {option.score} -- {formatSGD(option.costSGD)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          Advisory only: no action is taken until a planner records a decision in Interventions.
        </p>
      </Section>

      <Section title="Supporting evidence" source="computed">
        <ul className="list-inside list-disc space-y-0.5 text-xs text-slate-600 dark:text-slate-400">
          {evidence.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <Line label="Confidence" value={`${confidence.score}/100 (${confidence.level})`} />
        {report.warnings.length > 0 && (
          <ul className="mt-1 space-y-0.5 text-xs text-amber-700 dark:text-amber-400">
            {report.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
