import { buildVesselInterventions } from './vesselOps';
import type { DerivedMetrics } from './metrics';
import type { RankedIntervention } from './interventionRanker';
import type { SkuImpact } from './inventoryImpact';
import type { OperationalAlert, Scenario } from './types';
import type { VesselOpsRow, VesselScenarioContext } from './vesselOps';

// Deterministic intervention queue (plan 7.4): alerts derive from the current
// state with stable ids (no timestamps), so a recorded decision still matches
// its alert after a refresh. Each alert carries ranked options from the
// deterministic intervention models.

export const COLD_CHAIN_DELAY_LIMIT_HOURS = 8; // COMPLIANCE-01 un-powered dwell limit
export const REEFER_ALERT_MIN_CONTAINERS = 200; // substantial reefer parcels only

export interface QueueItem {
  alert: OperationalAlert;
  options: RankedIntervention[];
  recommended: RankedIntervention | null;
  primaryRow: VesselOpsRow | null;
  affectedCallIds: string[];
  inventorySummary: string;
}

const PENDING = new Set(['scheduled', 'arriving', 'waiting', 'delayed']);

function pendingRows(rows: VesselOpsRow[]): VesselOpsRow[] {
  return rows.filter((r) => PENDING.has(r.call.status));
}

function mostExposed(rows: VesselOpsRow[]): VesselOpsRow | null {
  return rows.reduce<VesselOpsRow | null>(
    (top, row) => (top === null || row.cargoRisk.total > top.cargoRisk.total ? row : top),
    null,
  );
}

function earliestEta(rows: VesselOpsRow[], fallback: Date): string {
  const etas = rows.map((r) => Date.parse(r.call.eta)).filter(Number.isFinite);
  return etas.length > 0 ? new Date(Math.min(...etas)).toISOString() : fallback.toISOString();
}

function inventorySummary(callIds: string[], skuImpacts: SkuImpact[]): string {
  const linked = skuImpacts.filter((i) => i.sku.linkedVesselCallId && callIds.includes(i.sku.linkedVesselCallId));
  if (linked.length === 0) return 'No linked SKUs affected.';
  const atRisk = linked.filter((i) => i.impact.expectedStockoutInDays !== null);
  if (atRisk.length === 0) return `${linked.length} linked SKU${linked.length === 1 ? '' : 's'}; no stockout projected.`;
  const worst = atRisk[0];
  return `${atRisk.length} of ${linked.length} linked SKUs face stockout${
    worst ? `; earliest ${worst.sku.sku} in ~${worst.impact.expectedStockoutInDays}d` : ''
  }.`;
}

export interface QueueInputs {
  derived: DerivedMetrics;
  rows: VesselOpsRow[];
  scenario: Scenario;
  skuImpacts: SkuImpact[];
  now: Date;
}

export function buildInterventionQueue({ derived, rows, scenario, skuImpacts, now }: QueueInputs): QueueItem[] {
  const context: VesselScenarioContext = {
    inventoryDays: derived.effectiveInputs.inventoryDays,
    weatherRisk: derived.effectiveInputs.weatherRisk,
    rerouteCost: scenario.rerouteCost,
    alternatePort: scenario.alternatePort,
  };
  const items: QueueItem[] = [];

  const push = (alert: OperationalAlert, affected: VesselOpsRow[]) => {
    const primary = mostExposed(affected);
    const options = primary ? buildVesselInterventions(primary, context) : [];
    const callIds = affected.map((r) => r.call.id);
    items.push({
      alert,
      options,
      recommended: options.find((o) => o.isRecommended) ?? null,
      primaryRow: primary,
      affectedCallIds: callIds,
      inventorySummary: inventorySummary(callIds, skuImpacts),
    });
  };

  // 1. Composite risk threshold breach.
  if (derived.metrics.riskLevel === 'High' || derived.metrics.riskLevel === 'Critical') {
    const affected = pendingRows(rows);
    push(
      {
        id: 'ALERT-RISK',
        title: `Composite risk is ${derived.metrics.riskLevel} (${derived.metrics.riskTotal}/100)`,
        trigger: `Effective berth wait ${derived.effectiveInputs.berthWait}h, weather ${derived.effectiveInputs.weatherRisk}, inventory ${derived.effectiveInputs.inventoryDays}d, urgency ${derived.effectiveInputs.cargoUrgency}`,
        severity: derived.metrics.riskLevel,
        probabilityPct: derived.metrics.riskLevel === 'Critical' ? 90 : 70,
        predictedStart: now.toISOString(),
        affectedVessels: affected.map((r) => r.call.vesselName),
        affectedContainers: affected.reduce((sum, r) => sum + r.call.cargo.containers, 0),
        confidencePct: 85,
      },
      affected,
    );
  }

  // 2. Berth conflicts (double bookings and outage assignments).
  for (const conflict of derived.berthConflicts) {
    const affected = rows.filter((r) => conflict.vessels.includes(r.call.vesselName));
    push(
      {
        id: `ALERT-CONFLICT-${conflict.berthId}-${conflict.kind}`,
        title: `Berth conflict on ${conflict.berthId}`,
        trigger: conflict.detail,
        severity: 'High',
        probabilityPct: 95,
        predictedStart: earliestEta(affected, now),
        affectedVessels: conflict.vessels,
        affectedContainers: affected.reduce((sum, r) => sum + r.call.cargo.containers, 0),
        confidencePct: 95,
      },
      affected.length > 0 ? affected : pendingRows(rows),
    );
  }

  // 3. Cold-chain exposure past the un-powered dwell limit.
  for (const row of pendingRows(rows)) {
    const coldChain = row.call.cargo.medicalContainers > 0 || row.call.cargo.reefers >= REEFER_ALERT_MIN_CONTAINERS;
    if (!coldChain || row.predictedDelayHours <= COLD_CHAIN_DELAY_LIMIT_HOURS) continue;
    const medical = row.call.cargo.medicalContainers > 0;
    push(
      {
        id: `ALERT-COLDCHAIN-${row.call.id}`,
        title: `Cold-chain exposure: ${row.call.vesselName}`,
        trigger: `Predicted delay ${row.predictedDelayHours}h exceeds the ${COLD_CHAIN_DELAY_LIMIT_HOURS}h un-powered reefer dwell limit (${row.call.cargo.reefers} reefers, ${row.call.cargo.medicalContainers} medical)`,
        severity: medical ? 'Critical' : 'High',
        probabilityPct: Math.min(95, 40 + Math.round(row.predictedDelayHours)),
        predictedStart: row.call.eta,
        affectedVessels: [row.call.vesselName],
        affectedContainers: row.call.cargo.containers,
        confidencePct: 90,
      },
      [row],
    );
  }

  // 4. High weather on the straits.
  if (derived.effectiveInputs.weatherRisk === 'High') {
    const affected = pendingRows(rows);
    push(
      {
        id: 'ALERT-WEATHER',
        title: 'High weather risk on the straits',
        trigger: 'Effective weather risk is High (wind above 62 km/h or waves above 3.0 m); pilotage may be suspended',
        severity: 'High',
        probabilityPct: 65,
        predictedStart: now.toISOString(),
        affectedVessels: affected.map((r) => r.call.vesselName),
        affectedContainers: affected.reduce((sum, r) => sum + r.call.cargo.containers, 0),
        confidencePct: 80,
      },
      affected,
    );
  }

  const severityOrder = { Critical: 0, High: 1, Medium: 2, Low: 3 } as const;
  return items.sort(
    (a, b) =>
      severityOrder[a.alert.severity] - severityOrder[b.alert.severity] ||
      b.alert.probabilityPct - a.alert.probabilityPct,
  );
}
