export type OptimizationDomain = 'routing' | 'warehouse' | 'scheduling';

export type SolverAlgorithm = 'sqa' | 'bifurcation' | 'classical';

export type SimulationStatus = 'idle' | 'annealing' | 'converged' | 'disrupted';

export type ChaosTool =
  | 'flood_corridor'
  | 'hub_outage'
  | 'demand_spike'
  | 'dock_strike';

export interface ScenarioPreset {
  id: string;
  name: string;
  region: string;
  nodeCount: number;
  assetCount: number;
  domainFocus: OptimizationDomain;
  hamiltonianScale: string;
}

export interface AnnealingParams {
  gamma: number; // Transverse field Γ (0.00 - 4.00)
  temperature: number; // Thermal temp T (0.01 - 2.00)
  trotterSlices: 4 | 8 | 16; // Trotter slices M
  iterations: number;
  nodeScale: number; // 50 - 500
  assetCount: number; // Vehicles / Hubs / Docks (4 - 32)
}

export interface DisruptionEvent {
  id: string;
  type: ChaosTool;
  x: number; // Normalized [0, 1] or percentage [0, 100] in UI
  y: number;
  radius?: number;
  label: string;
  timestamp: number;
}

// --- Scenario Graph Structures ---

export interface ScenarioNode {
  id: number;
  x: number; // Normalized [0.05, 0.95]
  y: number; // Normalized [0.05, 0.95]
  demand: number;
  priority: number; // 1..3
  clusterId: number;
  windowStart: number; // Normalized 0..24 hrs
  windowEnd: number;
  serviceTime: number;
  isDepot?: boolean;
  label: string;
}

export interface CandidateHub {
  id: number;
  x: number;
  y: number;
  capacity: number;
  fixedCost: number;
  label: string;
}

export interface ShipmentTask {
  id: number;
  originHub: number;
  duration: number; // in time slots (1..4)
  earliestStart: number; // slot index
  dueTime: number; // slot index
  priority: number; // 1..3
  conflictGroup: number;
  label: string;
}

export interface DockResource {
  id: number;
  label: string;
  capacityWeight: number;
}

export type TruckLiveStatus = 'En Route' | 'Loading' | 'Delayed' | 'At Depot';

export interface TruckLocationEntry {
  truckId: string; // 'T1' .. 'T14'
  lat: number;
  lng: number;
  locationLabel: string;
  status: TruckLiveStatus;
  headingDeg: number;
  speedKmh: number;
  currentStopIndex: number;
  progress: number; // 0..1
  updatedAt: string;
}

export interface TruckHistoryEvent {
  id: string;
  timestamp: string;
  label: string;
  detail: string;
  status: TruckLiveStatus;
}

export type IncidentCategory =
  | 'Breakdown'
  | 'Traffic Delay'
  | 'Shipment Issue'
  | 'Road Closure';

export interface IncidentReport {
  id: string;
  truckId: string;
  category: IncidentCategory;
  severity: 'High' | 'Medium' | 'Low';
  description: string;
  reportedBy: string;
  timestamp: string;
  resolved: boolean;
}

export type ComparisonMode = 'classical' | 'split' | 'quantum';

export interface FleetVehicle {
  id: string;
  truckIndex: number;
  type: string;
  homeHubLabel: string;
  maxCapacity: number;
  fuelType: string;
  fuelEfficiencyKmPerL: number;
  status: 'active' | 'maintenance';
}

export type DatasetSource =
  | { kind: 'demo'; label: string }
  | { kind: 'uploaded'; filename: string; rowCount: number };

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface ScenarioGraph {
  scenarioId: string;
  seed: number;
  nodeScale: number;
  resourceCount: number;
  nodes: ScenarioNode[];
  candidateHubs: CandidateHub[];
  shipments: ShipmentTask[];
  docks: DockResource[];
  disruptions: DisruptionEvent[];
  geoBounds?: GeoBounds;
}

// --- Solver Solution Payloads ---

export interface RoutingSolution {
  kind: 'routing';
  routes: number[][]; // Array of node ID sequences (excluding depot or including depot at ends)
  replicaGhosts: number[][][]; // Up to 4 secondary Trotter replica route sets
  totalDistanceKm: number;
  routeCrossings: number;
  fleetUtilizationPct: number;
  capacityViolations: number;
  vehicleCapacity?: number;
}

export interface WarehouseSolution {
  kind: 'warehouse';
  activeHubIds: number[];
  assignments: number[]; // index = nodeId, value = hubId
  hubLoads: Record<number, number>;
  hubCapacities: Record<number, number>;
  ghostHubIds: number[]; // Candidate hubs fluctuating in Trotter replicas
  avgFulfillmentRadiusKm: number;
  maxHubLoadPct: number;
  loadVariance: number;
  slaCoveragePct: number;
}

export interface GanttBlock {
  dockId: number;
  shipmentId: number;
  startSlot: number;
  endSlot: number;
  isTardy: boolean;
  hasConflict: boolean;
  priority: number;
}

export interface SchedulingSolution {
  kind: 'scheduling';
  blocks: GanttBlock[];
  oscillatorPositions: number[]; // Continuous bSB spin positions [-1, 1]
  makespanHours: number;
  dockConflicts: number;
  onTimeRatePct: number;
  dockUtilizationPct: number;
}

export type DomainSolution =
  | RoutingSolution
  | WarehouseSolution
  | SchedulingSolution;

export interface OscilloscopePoint {
  step: number;
  classicalE: number;
  quantumE: number;
  gamma: number;
  temp: number;
}

export interface OscilloscopeData {
  barrierHeight: number;
  classicalWellPos: number;
  quantumStatePos: number;
  tunnelingPulse: number;
  history: OscilloscopePoint[];
}

export interface DomainMetricsComparison {
  classical: Record<string, number>;
  quantum: Record<string, number>;
}

export interface ShockRecoveryMetrics {
  disruptionType: ChaosTool;
  classicalSpikePct: number;
  recoveryMs: number;
  preDisruptionEnergy: number;
  postRecoveryEnergy: number;
}

export interface WorkerSnapshot {
  epoch: number;
  domain: OptimizationDomain;
  scenarioId: string;
  graph: ScenarioGraph;
  iteration: number;
  maxIterations: number;
  elapsedMs: number;
  status: SimulationStatus;
  classicalEnergy: number;
  quantumEnergy: number;
  energyReductionPct: number;
  trotterSpread: number;
  chaosEvents: number[];
  lastRecovery: ShockRecoveryMetrics | null;
  oscilloscope: OscilloscopeData;
  classicalSolution: DomainSolution;
  quantumSolution: DomainSolution;
  metrics: DomainMetricsComparison;
  nodeCount: number;
  resourceCount: number;
}

export interface BenchmarkPointResult {
  nodeScale: number;
  classicalEnergy: number;
  quantumEnergy: number;
  energyGainPct: number;
  solveTimeMs: number;
  primaryKpiDelta: string;
}

// --- Web Worker Protocol ---

export type WorkerCommand =
  | {
      type: 'INIT_SCENARIO';
      payload: {
        epoch: number;
        domain: OptimizationDomain;
        scenarioId: string;
        params: AnnealingParams;
        disruptions: DisruptionEvent[];
        customGraph?: ScenarioGraph | null;
      };
    }
  | { type: 'START' }
  | { type: 'PAUSE' }
  | { type: 'STEP'; payload?: { steps?: number } }
  | { type: 'RESET' }
  | { type: 'UPDATE_PARAMS'; payload: Partial<AnnealingParams> }
  | { type: 'INJECT_DISRUPTION'; payload: DisruptionEvent }
  | { type: 'REMOVE_DISRUPTION'; payload: { id: string } }
  | { type: 'CLEAR_DISRUPTIONS' }
  | {
      type: 'APPLY_ROUTE_OVERRIDE';
      payload: {
        routes: number[][];
        totalDistanceKm: number;
      };
    }
  | { type: 'AUTO_RESOLVE_DOCKS' }
  | {
      type: 'BENCHMARK_POINT';
      payload: {
        domain: OptimizationDomain;
        scenarioId: string;
        nodeScale: number;
        assetCount: number;
        params: AnnealingParams;
      };
    };

export type WorkerEvent =
  | { type: 'SNAPSHOT'; payload: WorkerSnapshot }
  | { type: 'BENCHMARK_RESULT'; payload: BenchmarkPointResult }
  | { type: 'ERROR'; payload: { message: string } };

export interface TelemetrySnapshot {
  energyReductionPct: number | null;
  classicalCost: number | null;
  quantumCost: number | null;
  convergenceMs: number | null;
  distanceKm: number | null;
  fleetUtilizationPct: number | null;
  routeCrossings: number | null;
  capacityViolations: number | null;
  avgFulfillmentRadiusKm: number | null;
  hubLoadVariance: number | null;
  maxHubLoadPct: number | null;
  slaCoveragePct: number | null;
  makespanHrs: number | null;
  dockConflicts: number | null;
  onTimeRatePct: number | null;
  dockUtilizationPct: number | null;
  trotterSpread: number | null;
  iteration: number;
  maxIterations: number;
}
