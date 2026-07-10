import type { TerminalId } from '../domain/types';

// SIMULATED DATASET. Seed fixtures for the deterministic vessel simulator
// (src/domain/simulation/vesselSim.ts). Berthed names mirror OCCUPIED_VESSELS
// in terminalOps.ts so the map, the berth board, and vessel-calls matching
// all tell one story. MMSIs use the Singapore MID (563) in a reserved range.

export interface BerthedSeed {
  mmsi: number;
  name: string;
  terminal: TerminalId;
  slot: number;
}

export const BERTHED_SEEDS: BerthedSeed[] = [
  { mmsi: 563000101, name: 'MV Nordic Star', terminal: 'T1', slot: 0 },
  { mmsi: 563000102, name: 'MV Eastern Promise', terminal: 'T1', slot: 3 },
  { mmsi: 563000103, name: 'MV Sea Lion', terminal: 'T2', slot: 0 },
  { mmsi: 563000104, name: 'MV Coral Crest', terminal: 'T2', slot: 2 },
  { mmsi: 563000105, name: 'MV Baltic Wind', terminal: 'T3', slot: 0 },
  { mmsi: 563000106, name: 'MV Golden Meridian', terminal: 'T3', slot: 2 },
  { mmsi: 563000107, name: 'MV Harbour Light', terminal: 'T4', slot: 0 },
  { mmsi: 563000108, name: 'MV Southern Cross', terminal: 'T4', slot: 1 },
  { mmsi: 563000109, name: 'MV Ocean Virtue', terminal: 'T4', slot: 4 },
  { mmsi: 563000110, name: 'MV Strait Pioneer', terminal: 'T5', slot: 0 },
];

export interface WaitingSeed {
  mmsi: number;
  name: string;
  anchorLat: number;
  anchorLon: number;
  // Radians offset into the shared drift cycle so vessels do not move in step.
  driftPhase: number;
}

// All anchors sit inside WAITING_ANCHORAGE (lat 1.15-1.285, lon 103.45-103.612)
// with at least 0.01 deg margin so the drift never escapes the zone.
export const WAITING_SEEDS: WaitingSeed[] = [
  { mmsi: 563000201, name: 'MV Sea Eagle', anchorLat: 1.23, anchorLon: 103.52, driftPhase: 0 },
  { mmsi: 563000202, name: 'MV Pacific Trader', anchorLat: 1.25, anchorLon: 103.55, driftPhase: 1.1 },
  { mmsi: 563000203, name: 'MV Asian Horizon', anchorLat: 1.2, anchorLon: 103.5, driftPhase: 2.2 },
  { mmsi: 563000204, name: 'MV Meridian Bay', anchorLat: 1.26, anchorLon: 103.49, driftPhase: 3.3 },
  { mmsi: 563000205, name: 'MV Jurong Glory', anchorLat: 1.22, anchorLon: 103.57, driftPhase: 4.4 },
  { mmsi: 563000206, name: 'MV Tanjong Vale', anchorLat: 1.18, anchorLon: 103.54, driftPhase: 5.5 },
];

export interface TransitSeed {
  mmsi: number;
  name: string;
  laneId: 'tss-westbound' | 'tss-eastbound';
  // Fraction of a lane traverse this vessel starts ahead of the shared clock.
  phaseOffset: number;
  sog: number;
}

export const TRANSIT_SEEDS: TransitSeed[] = [
  { mmsi: 563000301, name: 'MV Sealink Meridian', laneId: 'tss-westbound', phaseOffset: 0.1, sog: 14 },
  { mmsi: 563000302, name: 'MV Horizon Star', laneId: 'tss-eastbound', phaseOffset: 0.45, sog: 13 },
  { mmsi: 563000303, name: 'MV Baltic Trader', laneId: 'tss-westbound', phaseOffset: 0.6, sog: 15 },
  { mmsi: 563000304, name: 'MV Golden Gate', laneId: 'tss-eastbound', phaseOffset: 0.85, sog: 12 },
];
