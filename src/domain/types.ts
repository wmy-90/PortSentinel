// Every shape in the system is defined here before any UI consumes it.
// Pure domain logic lives in sibling modules; components import types only.

// ---------------------------------------------------------------------------
// Shared scales
// ---------------------------------------------------------------------------

export type WeatherRisk = 'Low' | 'Medium' | 'High' | 'Unknown';
export type CargoUrgency = 'Normal' | 'High' | 'Critical';
export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';
export type RerouteCost = 'Low' | 'Medium' | 'High';
export type ServiceLevel = 0.9 | 0.95 | 0.99;

export type TerminalId = 'T1' | 'T2' | 'T3' | 'T4' | 'T5';
export const TERMINAL_IDS: readonly TerminalId[] = ['T1', 'T2', 'T3', 'T4', 'T5'];

export type Route = 'local' | 'quick' | 'full';

// ---------------------------------------------------------------------------
// Vessels and live feed
// ---------------------------------------------------------------------------

export type VesselStatus = 'berthed' | 'manoeuvring' | 'waiting' | 'transiting';
export type VesselLocation = TerminalId | 'anchorage' | 'transit';

export interface Vessel {
  mmsi: number;
  name: string;
  lat: number;
  lon: number;
  sog: number;
  cog?: number;
  heading?: number;
  navStatus?: number;
  typeCode?: number;
  destination?: string;
  location: VesselLocation;
  status: VesselStatus;
  lastSeen: string;
  trail: [number, number][];
}

// ---------------------------------------------------------------------------
// Scenario and simulation state
// ---------------------------------------------------------------------------

export interface WeatherPoint {
  wind_kmh: number;
  wave_m: number;
}

export interface Scenario {
  name: string;
  liveMode?: boolean;
  custom?: boolean;
  berthWait: number;
  inventoryDays: number;
  cargoUrgency: CargoUrgency;
  rerouteCost: RerouteCost;
  weatherRisk?: WeatherRisk;
  scenarioWeather?: { strait: WeatherPoint; sgStrait: WeatherPoint };
  cargoType: string;
  vesselName: string;
  origin: string;
  alternatePort: string;
  defaultBerthOccupancy: Record<TerminalId, number>;
  defaultWaitingCount: number;
  defaultWaitingVesselNames: string[];
  conflictFlag: string | null;
}

// Slider overrides layered on top of the active scenario; null = no override.
export interface Sim {
  berthWaitHours: number | null;
  inventoryDays: number | null;
  cargoUrgency: CargoUrgency | null;
  weatherRisk: WeatherRisk | null;
}

export interface Metrics {
  riskTotal: number;
  riskLevel: RiskLevel;
  resilience: number;
  berthOccupancyPct: Record<TerminalId, number>;
  avgBerthOccupancyPct: number;
  waitingCount: number;
  estimatedWaitHours: number;
  activeDisruptions: number;
}

export interface HistorySnapshot {
  at: string;
  resilience: number;
  riskTotal: number;
  berthWaitHours: number;
  weatherRisk: WeatherRisk;
  avgBerthOccupancyPct: number;
  disruptionCount: number;
  // Mode stamp (optional: snapshots persisted before this field existed lack
  // it and are treated as unknown, never as live).
  scenario?: string;
  live?: boolean;
}

// ---------------------------------------------------------------------------
// Cost model and optimizer
// ---------------------------------------------------------------------------

export interface CostLine {
  label: string;
  sgd: number;
}

export interface OptionEstimate {
  arrivalDay: number;
  stockoutDays: number;
  viable: boolean;
  totalCost: number;
  breakdown: CostLine[];
}

export type OptionKey = 'wait' | 'reroute' | 'expedite';
export type OptionEstimates = Record<OptionKey, OptionEstimate>;

// ---------------------------------------------------------------------------
// Disruption events (deterministic simulated fixture; shape retains the
// GDACS/EONET source values so historical records still parse)
// ---------------------------------------------------------------------------

export type DisruptionSeverity = 'green' | 'orange' | 'red' | 'unknown';

export interface Disruption {
  id: string;
  source: 'GDACS' | 'EONET' | 'Simulated';
  category: string;
  title: string;
  severity: DisruptionSeverity;
  lat: number;
  lon: number;
  startedAt: string | null;
  link?: string;
}

// ---------------------------------------------------------------------------
// Knowledge base and AI pipeline
// ---------------------------------------------------------------------------

export type KBDomain = 'port' | 'maritime' | 'inventory' | 'cost' | 'commander';

export interface KBChunk {
  id: string;
  title: string;
  source: string;
  domains: KBDomain[];
  tags: string[];
  text: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  calls: number;
}

// Mandatory visible structure for every decision-oriented AI response.
export interface AgentSections {
  situation: string;
  operationalImpact: string;
  recommendedIntervention: string;
  alternativeOptions: string;
  tradeOffs: string;
  inventoryImpact: string;
  confidence: string;
  evidence: string;
  dataLimitations: string;
  approvalStatus: ApprovalStatus;
}

// ---------------------------------------------------------------------------
// Terminal operations (simulated datasets -- always labelled Simulated in UI)
// ---------------------------------------------------------------------------

export interface BerthStatus {
  id: string;
  terminal: TerminalId;
  occupied: boolean;
  assignedVessel: string | null;
  available: boolean;
  unavailableUntil: string | null;
  delayHours: number;
  craneCount: number;
  craneCapacityMovesPerHour: number;
}

export type InventoryDependency = 'none' | 'partial' | 'critical';

export interface CargoProfile {
  containers: number;
  reefers: number;
  medicalContainers: number;
  urgency: CargoUrgency;
  inventoryDependency: InventoryDependency;
  description?: string;
}

export type VesselCallStatus = 'scheduled' | 'arriving' | 'waiting' | 'berthed' | 'departed' | 'delayed';

export interface VesselCall {
  id: string;
  vesselName: string;
  eta: string;
  etd: string;
  assignedBerth: string | null;
  cargo: CargoProfile;
  delayHours: number;
  status: VesselCallStatus;
  priority: CargoUrgency;
}

export interface TerminalTelemetry {
  at: string;
  berthOccupancyPct: Record<TerminalId, number>;
  yardUtilisationPct: number;
  craneProductivityMovesPerHour: number;
  vesselQueueLength: number;
  reeferDwellHours: number;
  equipmentAvailabilityPct: number;
}

// ---------------------------------------------------------------------------
// Interventions and human decision governance
// ---------------------------------------------------------------------------

export interface OperationalAlert {
  id: string;
  title: string;
  trigger: string;
  severity: RiskLevel;
  probabilityPct: number;
  predictedStart: string;
  affectedVessels: string[];
  affectedContainers: number;
  confidencePct: number;
}

export interface InterventionOption {
  id: string;
  action: string;
  costSGD: number;
  delayImpactHours: number;
  cargoRiskScore: number;
  inventoryImpactScore: number;
  feasible: boolean;
  notes?: string;
}

// Strict lifecycle: proposed -> under_review -> approved | rejected | escalated.
export type ApprovalStatus = 'proposed' | 'under_review' | 'approved' | 'rejected' | 'escalated';

// Which scenario was active when a record (decision, chat answer) was made,
// so the audit trail can distinguish drill records from live ones.
export interface ScenarioContext {
  name: string;
  live: boolean;
}

export interface InterventionDecision {
  id: string;
  alertId: string;
  optionId: string;
  status: ApprovalStatus;
  reviewer: string;
  rationale: string;
  evidence: string[];
  dataFreshness: DataFreshness[];
  aiConfidencePct: number | null;
  deterministicOutputs: Record<string, number | string>;
  decidedAt: string;
  // Optional: records persisted before the stamp existed lack it.
  scenarioContext?: ScenarioContext;
}

export interface SafetyStockImpact {
  affectedSkus: string[];
  daysOfCoverRemaining: number;
  expectedStockoutInDays: number | null;
  additionalCoverageDays: number;
  recommendedSafetyStockUnits: number;
  postArrivalCoverageDays: number;
  assumptions: string[];
}

export interface DataFreshness {
  source: string;
  lastUpdated: string | null;
  staleAfterMinutes: number;
  available: boolean;
}
