import type { CargoUrgency, InventoryDependency, ServiceLevel } from '../domain/types';

// SIMULATED DATASET. Downstream inventory positions and demand assumptions
// are Sealink Asia internal planning data; every value from this module
// renders with a <SourceTag variant="simulated"> label (plan section 9).
export const DATA_SOURCE = 'simulated' as const;

export interface InventorySku {
  sku: string;
  description: string;
  currentInventoryUnits: number;
  avgDailyDemandUnits: number;
  existingSafetyStockDays: number;
  serviceLevel: ServiceLevel;
  cargoPriority: CargoUrgency;
  inventoryDependency: InventoryDependency;
  linkedVesselCallId: string | null;
}

export const INVENTORY_SKUS: InventorySku[] = [
  {
    sku: 'MED-INSULIN-40',
    description: 'Refrigerated insulin (reefer, medical)',
    currentInventoryUnits: 460,
    avgDailyDemandUnits: 200,
    existingSafetyStockDays: 0.5,
    serviceLevel: 0.99,
    cargoPriority: 'Critical',
    inventoryDependency: 'critical',
    linkedVesselCallId: 'C-001',
  },
  {
    sku: 'MED-SURG-KITS',
    description: 'Sterile surgical kits',
    currentInventoryUnits: 950,
    avgDailyDemandUnits: 310,
    existingSafetyStockDays: 1,
    serviceLevel: 0.99,
    cargoPriority: 'Critical',
    inventoryDependency: 'critical',
    linkedVesselCallId: 'C-001',
  },
  {
    sku: 'ELEC-SSD-1TB',
    description: 'Consumer SSD modules',
    currentInventoryUnits: 5200,
    avgDailyDemandUnits: 1600,
    existingSafetyStockDays: 1.5,
    serviceLevel: 0.95,
    cargoPriority: 'High',
    inventoryDependency: 'partial',
    linkedVesselCallId: 'C-002',
  },
  {
    sku: 'ELEC-DISPLAY-27',
    description: '27-inch display panels',
    currentInventoryUnits: 2100,
    avgDailyDemandUnits: 540,
    existingSafetyStockDays: 2,
    serviceLevel: 0.95,
    cargoPriority: 'High',
    inventoryDependency: 'partial',
    linkedVesselCallId: 'C-002',
  },
  {
    sku: 'MACH-BEARING-SET',
    description: 'Industrial bearing assemblies',
    currentInventoryUnits: 3900,
    avgDailyDemandUnits: 620,
    existingSafetyStockDays: 3,
    serviceLevel: 0.9,
    cargoPriority: 'Normal',
    inventoryDependency: 'partial',
    linkedVesselCallId: 'C-003',
  },
  {
    sku: 'FRESH-PRODUCE-MIX',
    description: 'Chilled produce (reefer)',
    currentInventoryUnits: 1750,
    avgDailyDemandUnits: 830,
    existingSafetyStockDays: 0.5,
    serviceLevel: 0.95,
    cargoPriority: 'High',
    inventoryDependency: 'partial',
    linkedVesselCallId: 'C-005',
  },
  {
    sku: 'AUTO-BRAKE-PADS',
    description: 'Automotive brake components',
    currentInventoryUnits: 6200,
    avgDailyDemandUnits: 980,
    existingSafetyStockDays: 2.5,
    serviceLevel: 0.9,
    cargoPriority: 'Normal',
    inventoryDependency: 'partial',
    linkedVesselCallId: 'C-008',
  },
  {
    sku: 'RETAIL-APPAREL-Q3',
    description: 'Seasonal retail apparel',
    currentInventoryUnits: 11400,
    avgDailyDemandUnits: 1250,
    existingSafetyStockDays: 4,
    serviceLevel: 0.9,
    cargoPriority: 'Normal',
    inventoryDependency: 'none',
    linkedVesselCallId: 'C-009',
  },
];
