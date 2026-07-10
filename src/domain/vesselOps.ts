import { calcCargoRiskScore } from './cargoRiskScore';
import { estimateOptions } from './costModel';
import { rankInterventions } from './interventionRanker';
import type { CargoRisk } from './cargoRiskScore';
import type { RankedIntervention } from './interventionRanker';
import type {
  InterventionOption,
  RerouteCost,
  Vessel,
  VesselCall,
  WeatherRisk,
} from './types';

// Pure view-model logic for the Vessel Operations workspace: row building,
// search + faceted filtering, and the per-vessel intervention comparison.

export interface LivePosition {
  lat: number;
  lon: number;
  sog: number;
  location: string;
  lastSeen: string;
}

export interface VesselOpsRow {
  call: VesselCall;
  predictedDelayHours: number;
  cargoRisk: CargoRisk;
  livePosition: LivePosition | null;
}

// Calls not yet alongside absorb the port-wide berth wait on top of their own
// delay; berthed and departed calls carry only their recorded delay.
const PENDING_STATUSES = new Set<VesselCall['status']>(['scheduled', 'arriving', 'waiting', 'delayed']);

export function predictedDelayHours(call: VesselCall, effectiveBerthWaitHours: number): number {
  return PENDING_STATUSES.has(call.status)
    ? call.delayHours + effectiveBerthWaitHours
    : call.delayHours;
}

function normalizeName(name: string): string {
  return name.toUpperCase().replace(/^MV\s+/, '').replace(/\s+/g, ' ').trim();
}

export function matchLiveVessel(call: VesselCall, vessels: Vessel[]): LivePosition | null {
  const target = normalizeName(call.vesselName);
  const match = vessels.find((v) => normalizeName(v.name) === target);
  if (!match) return null;
  return { lat: match.lat, lon: match.lon, sog: match.sog, location: match.location, lastSeen: match.lastSeen };
}

export function buildVesselOpsRows(
  calls: VesselCall[],
  vessels: Vessel[],
  effectiveBerthWaitHours: number,
): VesselOpsRow[] {
  return calls.map((call) => {
    const delay = predictedDelayHours(call, effectiveBerthWaitHours);
    return {
      call,
      predictedDelayHours: delay,
      cargoRisk: calcCargoRiskScore({ profile: call.cargo, predictedDelayHours: delay }),
      livePosition: matchLiveVessel(call, vessels),
    };
  });
}

// ---------------------------------------------------------------------------
// Search and faceted filters (plan 7.2)
// ---------------------------------------------------------------------------

export type StatusFilter = 'arriving' | 'berthed' | 'waiting' | 'delayed';
export type AttributeFilter = 'medical' | 'reefer' | 'highPriority';

export interface VesselFilters {
  search: string;
  statuses: StatusFilter[];
  attributes: AttributeFilter[];
}

export const EMPTY_FILTERS: VesselFilters = { search: '', statuses: [], attributes: [] };

function matchesStatus(row: VesselOpsRow, filter: StatusFilter): boolean {
  switch (filter) {
    case 'arriving':
      return row.call.status === 'arriving' || row.call.status === 'scheduled';
    case 'berthed':
      return row.call.status === 'berthed';
    case 'waiting':
      return row.call.status === 'waiting';
    case 'delayed':
      return row.call.status === 'delayed' || row.call.delayHours > 0;
  }
}

function matchesAttribute(row: VesselOpsRow, filter: AttributeFilter): boolean {
  switch (filter) {
    case 'medical':
      return row.call.cargo.medicalContainers > 0;
    case 'reefer':
      return row.call.cargo.reefers > 0;
    case 'highPriority':
      return row.call.priority === 'High' || row.call.priority === 'Critical';
  }
}

// Status chips widen the selection (OR); attribute chips narrow it (AND);
// search narrows further across name, cargo description, and berth.
export function filterRows(rows: VesselOpsRow[], filters: VesselFilters): VesselOpsRow[] {
  const query = filters.search.trim().toLowerCase();
  return rows.filter((row) => {
    if (filters.statuses.length > 0 && !filters.statuses.some((s) => matchesStatus(row, s))) return false;
    if (!filters.attributes.every((a) => matchesAttribute(row, a))) return false;
    if (query.length > 0) {
      const haystack = [
        row.call.vesselName,
        row.call.cargo.description ?? '',
        row.call.assignedBerth ?? '',
        row.call.status,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// KPI: containers at risk (plan 7.1)
// ---------------------------------------------------------------------------

export function containersAtRisk(rows: VesselOpsRow[]): number {
  return rows
    .filter((row) => row.cargoRisk.level === 'High' || row.cargoRisk.level === 'Critical')
    .reduce((sum, row) => sum + row.call.cargo.containers, 0);
}

// ---------------------------------------------------------------------------
// Per-vessel intervention comparison (inspector, plan 7.2)
// ---------------------------------------------------------------------------

export interface VesselScenarioContext {
  inventoryDays: number;
  weatherRisk: WeatherRisk;
  rerouteCost: RerouteCost;
  alternatePort: string;
}

// Inventory pressure saturates at three projected stockout days.
function inventoryImpactScore(stockoutDays: number): number {
  return Math.min(100, Math.round((stockoutDays / 3) * 100));
}

export function buildVesselInterventions(
  row: VesselOpsRow,
  context: VesselScenarioContext,
): RankedIntervention[] {
  const estimates = estimateOptions({
    effectiveBerthWait: row.predictedDelayHours,
    effectiveWeatherRisk: context.weatherRisk,
    inventoryDays: context.inventoryDays,
    rerouteCost: context.rerouteCost,
    alternatePort: context.alternatePort,
  });

  const toOption = (
    id: string,
    action: string,
    estimate: (typeof estimates)['wait'],
    feasible: boolean,
  ): InterventionOption => {
    const delayImpactHours = Math.round(estimate.arrivalDay * 24);
    return {
      id,
      action,
      costSGD: estimate.totalCost,
      delayImpactHours,
      cargoRiskScore: calcCargoRiskScore({ profile: row.call.cargo, predictedDelayHours: delayImpactHours }).total,
      inventoryImpactScore: inventoryImpactScore(estimate.stockoutDays),
      feasible,
    };
  };

  return rankInterventions([
    toOption('wait', 'Hold at anchorage and wait for a berth window', estimates.wait, estimates.wait.viable),
    toOption(
      'reroute',
      `Reroute via ${context.alternatePort}`,
      estimates.reroute,
      estimates.reroute.viable && context.alternatePort !== 'N/A',
    ),
    toOption('expedite', 'Expedite discharge via priority berth window', estimates.expedite, estimates.expedite.viable),
  ]);
}
