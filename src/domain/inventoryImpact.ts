import { COST_ASSUMPTIONS } from './costModel';
import { calcSafetyStockAdjustment } from './safetyStockAdjustment';
import type { InventorySku } from '../data/cargoInventory';
import type { SafetyStockImpact } from './types';
import type { VesselOpsRow } from './vesselOps';

// Bridges the vessel schedule to the deterministic safety-stock model: every
// SKU linked to a delayed call gets a computed impact. The AI may explain
// these figures but never generates them (plan 5.5).

export interface SkuImpact {
  sku: InventorySku;
  vesselName: string;
  predictedDelayDays: number;
  impact: SafetyStockImpact;
}

export function calcInventoryImpacts(rows: VesselOpsRow[], skus: InventorySku[]): SkuImpact[] {
  const rowByCallId = new Map(rows.map((row) => [row.call.id, row]));
  const impacts: SkuImpact[] = [];

  for (const sku of skus) {
    if (!sku.linkedVesselCallId) continue;
    const row = rowByCallId.get(sku.linkedVesselCallId);
    if (!row) continue;
    const predictedDelayDays = Math.round((row.predictedDelayHours / 24) * 10) / 10;
    impacts.push({
      sku,
      vesselName: row.call.vesselName,
      predictedDelayDays,
      impact: calcSafetyStockAdjustment({
        sku: sku.sku,
        predictedDelayDays,
        currentInventoryUnits: sku.currentInventoryUnits,
        avgDailyDemandUnits: sku.avgDailyDemandUnits,
        // Replenishment sized to the standard cycle (documented assumption).
        incomingCargoUnits: sku.avgDailyDemandUnits * COST_ASSUMPTIONS.REPLENISH_DAYS,
        cargoPriority: sku.cargoPriority,
        existingSafetyStockDays: sku.existingSafetyStockDays,
        serviceLevel: sku.serviceLevel,
      }),
    });
  }

  return impacts.sort((a, b) => {
    const aStockout = a.impact.expectedStockoutInDays ?? Number.POSITIVE_INFINITY;
    const bStockout = b.impact.expectedStockoutInDays ?? Number.POSITIVE_INFINITY;
    return aStockout - bStockout;
  });
}

export function atRiskImpacts(impacts: SkuImpact[]): SkuImpact[] {
  return impacts.filter((i) => i.impact.expectedStockoutInDays !== null);
}
