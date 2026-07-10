import { describe, expect, it } from 'vitest';
import { INVENTORY_SKUS } from '../../src/data/cargoInventory';
import { BERTHS, getTerminalTelemetry } from '../../src/data/terminalOps';
import { getVesselCalls } from '../../src/data/vesselCalls';
import { BERTH_CAPACITY } from '../../src/domain/vesselClassifier';
import { TERMINAL_IDS } from '../../src/domain/types';

const NOW = new Date('2026-07-05T12:00:00Z');

describe('terminalOps', () => {
  it('models one berth per capacity slot with unique ids', () => {
    const totalCapacity = TERMINAL_IDS.reduce((sum, t) => sum + BERTH_CAPACITY[t], 0);
    expect(BERTHS).toHaveLength(totalCapacity);
    expect(new Set(BERTHS.map((b) => b.id)).size).toBe(totalCapacity);
  });

  it('includes Berth 03 on T1 for the demo scenario', () => {
    const b03 = BERTHS.find((b) => b.id === 'B03');
    expect(b03).toBeDefined();
    expect(b03!.terminal).toBe('T1');
    expect(b03!.available).toBe(true);
  });

  it('marks occupied berths consistently', () => {
    for (const berth of BERTHS) {
      expect(berth.occupied).toBe(berth.assignedVessel !== null);
      expect(berth.craneCount).toBeGreaterThan(0);
      expect(berth.craneCapacityMovesPerHour).toBeGreaterThan(0);
    }
  });

  it('produces deterministic, bounded telemetry', () => {
    const a = getTerminalTelemetry(NOW);
    const b = getTerminalTelemetry(new Date(NOW));
    expect(a).toEqual(b);
    for (const t of TERMINAL_IDS) {
      expect(a.berthOccupancyPct[t]).toBeGreaterThanOrEqual(0);
      expect(a.berthOccupancyPct[t]).toBeLessThanOrEqual(100);
    }
    expect(a.yardUtilisationPct).toBeGreaterThanOrEqual(0);
    expect(a.yardUtilisationPct).toBeLessThanOrEqual(100);
    expect(a.vesselQueueLength).toBeGreaterThanOrEqual(0);
  });

  it('varies telemetry across the day', () => {
    const noon = getTerminalTelemetry(new Date('2026-07-05T12:00:00Z'));
    const midnight = getTerminalTelemetry(new Date('2026-07-05T00:00:00Z'));
    expect(noon).not.toEqual(midnight);
  });
});

describe('vesselCalls', () => {
  const calls = getVesselCalls(NOW);

  it('is deterministic for a fixed clock and has unique ids', () => {
    expect(getVesselCalls(new Date(NOW))).toEqual(calls);
    expect(new Set(calls.map((c) => c.id)).size).toBe(calls.length);
  });

  it('pins the demo fixture: three vessels on Berth 03, one with medical and reefer cargo', () => {
    const b03 = calls.filter((c) => c.assignedBerth === 'B03');
    expect(b03).toHaveLength(3);
    const medical = b03.filter((c) => c.cargo.medicalContainers > 0);
    expect(medical).toHaveLength(1);
    expect(medical[0]!.vesselName).toBe('MV Sealink Meridian');
    expect(medical[0]!.cargo.reefers).toBeGreaterThan(0);
    expect(medical[0]!.cargo.urgency).toBe('Critical');
  });

  it('produces valid, non-overlapping-in-time windows per call', () => {
    for (const call of calls) {
      const eta = Date.parse(call.eta);
      const etd = Date.parse(call.etd);
      expect(Number.isFinite(eta)).toBe(true);
      expect(etd).toBeGreaterThan(eta);
      expect(call.priority).toBe(call.cargo.urgency);
    }
  });

  it('covers arriving, berthed, waiting, and delayed statuses for the filters', () => {
    const statuses = new Set(calls.map((c) => c.status));
    for (const s of ['arriving', 'berthed', 'waiting', 'delayed', 'scheduled']) {
      expect(statuses.has(s as never), s).toBe(true);
    }
  });
});

describe('cargoInventory', () => {
  it('provides well-formed SKUs with positive quantities', () => {
    expect(INVENTORY_SKUS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(INVENTORY_SKUS.map((s) => s.sku)).size).toBe(INVENTORY_SKUS.length);
    for (const sku of INVENTORY_SKUS) {
      expect(sku.currentInventoryUnits).toBeGreaterThan(0);
      expect(sku.avgDailyDemandUnits).toBeGreaterThan(0);
      expect([0.9, 0.95, 0.99]).toContain(sku.serviceLevel);
    }
  });

  it('links the medical SKUs to the demo vessel', () => {
    const medical = INVENTORY_SKUS.filter((s) => s.sku.startsWith('MED-'));
    expect(medical.length).toBeGreaterThanOrEqual(2);
    for (const sku of medical) {
      expect(sku.linkedVesselCallId).toBe('C-001');
      expect(sku.inventoryDependency).toBe('critical');
    }
  });
});
