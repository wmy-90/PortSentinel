import type { CargoProfile, VesselCall, VesselCallStatus } from '../domain/types';

// SIMULATED DATASET. Vessel call schedules with berth assignments are internal
// terminal data with no public source; every value from this module renders
// with a <SourceTag variant="simulated"> label (plan section 9).
export const DATA_SOURCE = 'simulated' as const;

const HOUR_MS = 60 * 60 * 1000;

interface CallSeed {
  id: string;
  vesselName: string;
  etaOffsetH: number;
  durationH: number;
  assignedBerth: string | null;
  cargo: CargoProfile;
  delayHours: number;
  status: VesselCallStatus;
}

// The three B03 calls are the fixture for the demo scenario (plan section 13):
// Berth 03 unavailable for two hours affects exactly these vessels, and
// MV Sealink Meridian carries the medical + reefer cargo.
const SEEDS: CallSeed[] = [
  {
    id: 'C-001',
    vesselName: 'MV Sealink Meridian',
    etaOffsetH: 1.5,
    durationH: 9,
    assignedBerth: 'B03',
    cargo: { containers: 1840, reefers: 410, medicalContainers: 12, urgency: 'Critical', inventoryDependency: 'critical', description: 'Medical supplies and reefer produce' },
    delayHours: 0,
    status: 'arriving',
  },
  {
    id: 'C-002',
    vesselName: 'MV Pacific Trader',
    etaOffsetH: 11,
    durationH: 8,
    assignedBerth: 'B03',
    cargo: { containers: 2210, reefers: 60, medicalContainers: 0, urgency: 'High', inventoryDependency: 'partial', description: 'Consumer electronics' },
    delayHours: 2,
    status: 'delayed',
  },
  {
    id: 'C-003',
    vesselName: 'MV Asian Horizon',
    etaOffsetH: 20,
    durationH: 7,
    assignedBerth: 'B03',
    cargo: { containers: 1620, reefers: 0, medicalContainers: 0, urgency: 'Normal', inventoryDependency: 'partial', description: 'Industrial machinery parts' },
    delayHours: 0,
    status: 'scheduled',
  },
  {
    id: 'C-004',
    vesselName: 'MV Nordic Star',
    etaOffsetH: -6,
    durationH: 12,
    assignedBerth: 'B01',
    cargo: { containers: 2050, reefers: 120, medicalContainers: 0, urgency: 'Normal', inventoryDependency: 'none', description: 'Mixed dry cargo' },
    delayHours: 0,
    status: 'berthed',
  },
  {
    id: 'C-005',
    vesselName: 'MV Sea Lion',
    etaOffsetH: -4,
    durationH: 10,
    assignedBerth: 'B05',
    cargo: { containers: 1450, reefers: 300, medicalContainers: 0, urgency: 'High', inventoryDependency: 'partial', description: 'Reefer produce' },
    delayHours: 0,
    status: 'berthed',
  },
  {
    id: 'C-006',
    vesselName: 'MV Baltic Wind',
    etaOffsetH: -2,
    durationH: 9,
    assignedBerth: 'B10',
    cargo: { containers: 1980, reefers: 40, medicalContainers: 0, urgency: 'Normal', inventoryDependency: 'none', description: 'Steel coils and project cargo' },
    delayHours: 0,
    status: 'berthed',
  },
  {
    id: 'C-007',
    vesselName: 'MV Coral Crest',
    etaOffsetH: 3,
    durationH: 8,
    assignedBerth: 'B07',
    cargo: { containers: 1230, reefers: 0, medicalContainers: 0, urgency: 'Normal', inventoryDependency: 'none', description: 'Bagged commodities' },
    delayHours: 0,
    status: 'arriving',
  },
  {
    id: 'C-008',
    vesselName: 'MV Sea Eagle',
    etaOffsetH: 5,
    durationH: 8,
    assignedBerth: null,
    cargo: { containers: 1710, reefers: 90, medicalContainers: 0, urgency: 'High', inventoryDependency: 'partial', description: 'Automotive parts' },
    delayHours: 4,
    status: 'waiting',
  },
  {
    id: 'C-009',
    vesselName: 'MV Harbour Light',
    etaOffsetH: -8,
    durationH: 14,
    assignedBerth: 'B15',
    cargo: { containers: 2380, reefers: 200, medicalContainers: 0, urgency: 'Normal', inventoryDependency: 'partial', description: 'Retail consumer goods' },
    delayHours: 0,
    status: 'berthed',
  },
  {
    id: 'C-010',
    vesselName: 'MV Southern Cross',
    etaOffsetH: 8,
    durationH: 6,
    assignedBerth: 'B16',
    cargo: { containers: 890, reefers: 0, medicalContainers: 0, urgency: 'Normal', inventoryDependency: 'none', description: 'Empty repositioning' },
    delayHours: 0,
    status: 'scheduled',
  },
  {
    id: 'C-011',
    vesselName: 'MV Strait Pioneer',
    etaOffsetH: -12,
    durationH: 11,
    assignedBerth: 'B21',
    cargo: { containers: 1560, reefers: 80, medicalContainers: 2, urgency: 'High', inventoryDependency: 'partial', description: 'Pharma and general cargo' },
    delayHours: 0,
    status: 'berthed',
  },
  {
    id: 'C-012',
    vesselName: 'MV Eastern Promise',
    etaOffsetH: 15,
    durationH: 8,
    assignedBerth: null,
    cargo: { containers: 1340, reefers: 20, medicalContainers: 0, urgency: 'Normal', inventoryDependency: 'none', description: 'Mixed dry cargo' },
    delayHours: 6,
    status: 'delayed',
  },
];

// ETAs are offsets from `now` so the schedule always brackets the current
// time; the same `now` always produces the same schedule.
export function getVesselCalls(now: Date): VesselCall[] {
  return SEEDS.map((seed) => {
    const eta = new Date(now.getTime() + seed.etaOffsetH * HOUR_MS);
    const etd = new Date(eta.getTime() + seed.durationH * HOUR_MS);
    return {
      id: seed.id,
      vesselName: seed.vesselName,
      eta: eta.toISOString(),
      etd: etd.toISOString(),
      assignedBerth: seed.assignedBerth,
      cargo: seed.cargo,
      delayHours: seed.delayHours,
      status: seed.status,
      priority: seed.cargo.urgency,
    };
  });
}
