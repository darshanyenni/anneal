import { create } from 'zustand';
import {
  getCorridorLandmarks,
  VIZAG_AP_HUBS,
  VIZAG_DEPOT,
} from '@/data/defaultVizagShipments';
import {
  normalizeDatasetCoordinates,
  worldToLatLng,
} from '@/engine/geoProjection';
import { generateScenarioGraph } from '@/engine/scenarios';
import { annealWorkerClient } from '@/engine/workerClient';
import { parseStateFromUrl } from '@/utils/urlState';
import type {
  AnnealingParams,
  ChaosTool,
  ComparisonMode,
  DatasetSource,
  DisruptionEvent,
  FleetVehicle,
  OptimizationDomain,
  ScenarioGraph,
  ScenarioNode,
  ScenarioPreset,
  SimulationStatus,
  SolverAlgorithm,
  TelemetrySnapshot,
  TruckLiveStatus,
  TruckLocationEntry,
  WorkerSnapshot,
} from '@/types/simulation';

export const ANNEAL_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

export type ActiveOverlay =
  | 'none'
  | 'physics'
  | 'chaos'
  | 'telemetry'
  | 'architect'
  | 'benchmark'
  | 'export';

export const DEMO_SCENARIOS: ScenarioPreset[] = [
  {
    id: 'deccan-monsoon',
    name: 'Visakhapatnam AP',
    region: 'IN-AP · 17.70°N 83.30°E',
    nodeCount: 36,
    assetCount: 8,
    domainFocus: 'routing',
    hamiltonianScale: '35×8 QUBO',
  },
  {
    id: 'rotterdam-ruhr',
    name: 'Rotterdam–Ruhr',
    region: 'EU-NL/DE · 51.92°N 4.47°E',
    nodeCount: 240,
    assetCount: 12,
    domainFocus: 'warehouse',
    hamiltonianScale: '240×12 QUBO',
  },
  {
    id: 'tokyo-micro',
    name: 'Tokyo Micro',
    region: 'JP-KANTO · 35.67°N 139.65°E',
    nodeCount: 320,
    assetCount: 18,
    domainFocus: 'scheduling',
    hamiltonianScale: '320×18 QUBO',
  },
  {
    id: 'pacific-med-air',
    name: 'Pacific Med-Air',
    region: 'PAC-RIM · 14.59°N 120.98°E',
    nodeCount: 120,
    assetCount: 10,
    domainFocus: 'routing',
    hamiltonianScale: '120×10 QUBO',
  },
];

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  energyReductionPct: null,
  classicalCost: null,
  quantumCost: null,
  convergenceMs: null,
  distanceKm: null,
  fleetUtilizationPct: null,
  routeCrossings: null,
  capacityViolations: null,
  avgFulfillmentRadiusKm: null,
  hubLoadVariance: null,
  maxHubLoadPct: null,
  slaCoveragePct: null,
  makespanHrs: null,
  dockConflicts: null,
  onTimeRatePct: null,
  dockUtilizationPct: null,
  trotterSpread: null,
  iteration: 0,
  maxIterations: 250,
};

function mapSnapshotToTelemetry(snap: WorkerSnapshot): TelemetrySnapshot {
  const qm = snap.metrics.quantum;
  return {
    energyReductionPct: snap.energyReductionPct,
    classicalCost: snap.classicalEnergy,
    quantumCost: snap.quantumEnergy,
    convergenceMs: snap.elapsedMs,
    distanceKm: qm.distanceKm ?? null,
    fleetUtilizationPct: qm.fleetUtilizationPct ?? null,
    routeCrossings: qm.routeCrossings ?? null,
    capacityViolations: qm.capacityViolations ?? null,
    avgFulfillmentRadiusKm: qm.avgFulfillmentRadiusKm ?? null,
    hubLoadVariance: qm.loadVariance ?? null,
    maxHubLoadPct: qm.maxHubLoadPct ?? null,
    slaCoveragePct: qm.slaCoveragePct ?? null,
    makespanHrs: qm.makespanHours ?? null,
    dockConflicts: qm.dockConflicts ?? null,
    onTimeRatePct: qm.onTimeRatePct ?? null,
    dockUtilizationPct: qm.dockUtilizationPct ?? null,
    trotterSpread: snap.trotterSpread,
    iteration: snap.iteration,
    maxIterations: snap.maxIterations,
  };
}

export type ViewMode = 'hero' | 'simulator';
export type EmployeeSection =
  | 'overview'
  | 'routing'
  | 'warehouse'
  | 'scheduling'
  | 'shipments'
  | 'fleet'
  | 'datasets';
export type RouteViewMode = 'network' | 'map';
export type FuelMode = 'diesel' | 'ev';

export interface CsvShipmentInput {
  id: string;
  name: string;
  lat: number;
  lng: number;
  demand: number;
  priority: 1 | 2 | 3;
  windowStart: number;
  windowEnd: number;
}

interface SimulationStore {
  viewMode: ViewMode;
  activeSection: EmployeeSection;
  sidebarOpen: boolean;
  activeOverlay: ActiveOverlay;
  routeViewMode: RouteViewMode;
  selectedTruckId: number | null;
  hiddenTruckIds: number[];
  selectedHubId: number | null;
  hubZoom: number;
  hubPan: { x: number; y: number };
  showBifurcationStrip: boolean;
  fuelMode: FuelMode;
  fuelPricePerL: number;
  fuelEfficiencyKmPerL: number;
  avgSpeedKmh: number;
  stopDwellMin: number;
  fleet: FleetVehicle[];
  customGraph: ScenarioGraph | null;
  datasetSource: DatasetSource;
  domain: OptimizationDomain;
  algorithm: SolverAlgorithm;
  scenario: ScenarioPreset;
  params: AnnealingParams;
  status: SimulationStatus;
  fleetPlaying: boolean;
  comparisonMode: ComparisonMode;
  phaseCurtain: number; // 0..100, default 50
  truckLocations: Record<string, TruckLocationEntry>;
  simulateLiveMovement: boolean;
  armedChaosTool: ChaosTool | null;
  disruptions: DisruptionEvent[];
  telemetry: TelemetrySnapshot;
  lastRoutingSummary: {
    classicalDistanceKm: number;
    quantumDistanceKm: number;
    vehicleCapacity: number;
  } | null;
  lastSchedulingSummary: {
    dockConflicts: number;
    onTimeRatePct: number;
    dockCount: number;
  } | null;
  aiModalOpen: boolean;
  benchmarkModalOpen: boolean;
  showGhosts: boolean;
  oscilloscopePinned: boolean;

  initEngine: () => void;
  enterSimulator: (opts?: {
    domain?: OptimizationDomain;
    section?: EmployeeSection;
    autoChaosDemo?: boolean;
  }) => void;
  returnToHero: () => void;
  setActiveOverlay: (overlay: ActiveOverlay) => void;
  toggleOverlay: (overlay: ActiveOverlay) => void;
  closeOverlays: () => void;
  setDomain: (domain: OptimizationDomain) => void;
  setAlgorithm: (algorithm: SolverAlgorithm) => void;
  setScenario: (scenarioId: string) => void;
  updateParams: (patch: Partial<AnnealingParams>) => void;
  setStatus: (status: SimulationStatus) => void;
  setComparisonMode: (mode: ComparisonMode) => void;
  setPhaseCurtain: (pct: number) => void;
  updateTruckLocation: (
    truckId: string,
    patch: Partial<{
      lat: number;
      lng: number;
      locationLabel: string;
      status: TruckLiveStatus;
    }>
  ) => void;
  setSimulateLiveMovement: (on: boolean) => void;
  toggleChaosTool: (tool: ChaosTool | null) => void;
  detonateChaos: (x: number, y: number) => void;
  removeDisruption: (id: string) => void;
  clearDisruptions: () => void;
  igniteAnneal: () => void;
  pauseAnneal: () => void;
  resetSimulation: () => void;
  stepSimulation: () => void;
  setAiModalOpen: (open: boolean) => void;
  setBenchmarkModalOpen: (open: boolean) => void;
  setShowGhosts: (show: boolean) => void;
  setOscilloscopePinned: (pinned: boolean) => void;
  setActiveSection: (section: EmployeeSection) => void;
  setSidebarOpen: (open: boolean) => void;
  setRouteViewMode: (mode: RouteViewMode) => void;
  setSelectedTruckId: (truckId: number | null) => void;
  toggleTruckVisibility: (truckId: number) => void;
  setAllTrucksVisible: (visible: boolean) => void;
  setFuelMode: (mode: FuelMode) => void;
  setFuelPricePerL: (price: number) => void;
  setFuelEfficiencyKmPerL: (kmPerL: number) => void;
  setSelectedHubId: (hubId: number | null) => void;
  setHubZoom: (zoom: number) => void;
  setHubPan: (pan: { x: number; y: number }) => void;
  resetHubView: () => void;
  toggleHubOutage: (hubId: number, x: number, y: number, label: string) => void;
  setShowBifurcationStrip: (show: boolean) => void;
  addShipment: (input: {
    label: string;
    x: number;
    y: number;
    demand: number;
    priority: 1 | 2 | 3;
    windowStart: number;
    windowEnd: number;
  }) => void;
  updateShipment: (
    id: number,
    patch: Partial<Pick<ScenarioNode, 'label' | 'x' | 'y' | 'demand' | 'priority' | 'windowStart' | 'windowEnd'>>
  ) => void;
  deleteShipment: (id: number) => void;
  addVehicle: (input: {
    id: string;
    type: string;
    homeHubLabel: string;
    maxCapacity: number;
    fuelType: string;
    fuelEfficiencyKmPerL: number;
  }) => void;
  updateVehicle: (
    id: string,
    patch: Partial<Pick<FleetVehicle, 'type' | 'homeHubLabel' | 'maxCapacity' | 'fuelType' | 'fuelEfficiencyKmPerL'>>
  ) => void;
  toggleVehicleStatus: (id: string) => void;
  applyUploadedDataset: (filename: string, rows: CsvShipmentInput[]) => void;
  resetToDemoDataset: () => void;
}

const CHAOS_PREFIX: Record<ChaosTool, string> = {
  flood_corridor: 'FLOOD',
  hub_outage: 'OUTAGE',
  demand_spike: 'SPIKE',
  dock_strike: 'STRIKE',
};

const PROTECTED_STORAGE_KEYS = new Set([
  'anneal_theme',
  'anneal_tier1_primary',
  'anneal_tier2_primary',
  'anneal_or_key',
]);

function isOutsideAndhraPradesh(lat: number, lng: number): boolean {
  return lat < 15.5 || lat > 19.2 || lng < 79.5 || lng > 84.8;
}

/**
 * Discard any stale cached/localStorage shipment dataset (>100 rows or outside Andhra Pradesh)
 * so the 35-shipment Visakhapatnam & AP demo loads cleanly on startup.
 */
function purgeStaleCachedDatasets(): void {
  if (typeof window === 'undefined') return;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key || PROTECTED_STORAGE_KEYS.has(key)) continue;
        const raw = storage.getItem(key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as unknown;
          const rows = Array.isArray(parsed)
            ? parsed
            : parsed && typeof parsed === 'object'
              ? ((parsed as Record<string, unknown>).nodes ??
                (parsed as Record<string, unknown>).rows ??
                (parsed as Record<string, unknown>).shipments ??
                (parsed as Record<string, unknown>).state)
              : null;
          if (Array.isArray(rows)) {
            const hasOutOfAp = rows.some((r) => {
              if (!r || typeof r !== 'object') return false;
              const rec = r as Record<string, unknown>;
              const lat = Number(rec.lat ?? rec.order_latitude);
              const lng = Number(rec.lng ?? rec.order_longitude);
              return (
                Number.isFinite(lat) &&
                Number.isFinite(lng) &&
                isOutsideAndhraPradesh(lat, lng)
              );
            });
            if (rows.length > 100 || hasOutOfAp) {
              toRemove.push(key);
            }
          }
        } catch {
          // Ignore non-JSON keys
        }
      }
      for (const k of toRemove) {
        storage.removeItem(k);
      }
    } catch {
      // Ignore storage access errors
    }
  }
}

purgeStaleCachedDatasets();

let workerInitialized = false;
let scaleDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let liveMoveTimer: ReturnType<typeof setInterval> | null = null;
let liveMoveTick = 0;

// Shared 60fps truck playback progress (0.0 -> 1.0) synchronized across
// Network Field and Geographical Map without triggering React re-renders per frame.
let sharedFleetProgress = 0;
let sharedFleetLastMs = 0;
let sharedFleetPlaying = false;
const SHARED_FLEET_SPEED_PER_SEC = 0.085;

export function getSharedFleetProgress(nowMs: number = performance.now()): number {
  if (sharedFleetPlaying) {
    if (sharedFleetLastMs > 0) {
      const dt = Math.min(0.05, Math.max(0, (nowMs - sharedFleetLastMs) / 1000));
      sharedFleetProgress = (sharedFleetProgress + dt * SHARED_FLEET_SPEED_PER_SEC) % 1;
    }
    sharedFleetLastMs = nowMs;
  } else {
    sharedFleetLastMs = nowMs;
  }
  return sharedFleetProgress;
}

export function peekSharedFleetProgress(): number {
  return sharedFleetProgress;
}

export function setSharedFleetPlaying(playing: boolean) {
  sharedFleetPlaying = playing;
  sharedFleetLastMs = typeof performance !== 'undefined' ? performance.now() : 0;
}

export function resetSharedFleetProgress() {
  sharedFleetProgress = 0;
  sharedFleetPlaying = false;
  sharedFleetLastMs = typeof performance !== 'undefined' ? performance.now() : 0;
}

function stopLiveMoveTimer() {
  if (liveMoveTimer !== null) {
    clearInterval(liveMoveTimer);
    liveMoveTimer = null;
  }
}

function buildInitialTruckLocations(scenarioId: string): Record<string, TruckLocationEntry> {
  const landmarks = getCorridorLandmarks(scenarioId);
  const depot = landmarks[0] ?? VIZAG_DEPOT;
  const nowIso = new Date().toISOString();
  const out: Record<string, TruckLocationEntry> = {};
  for (let i = 1; i <= 14; i++) {
    const id = `T${i}`;
    out[id] = {
      truckId: id,
      lat: depot.lat,
      lng: depot.lng,
      locationLabel: depot.label,
      status: 'At Depot',
      updatedAt: nowIso,
    };
  }
  return out;
}
const rawUrlHydration = parseStateFromUrl();
const urlHydration =
  rawUrlHydration &&
  (!rawUrlHydration.nodeScale || rawUrlHydration.nodeScale <= 100)
    ? rawUrlHydration
    : null;
const initialScenario =
  (urlHydration?.scenarioId &&
    DEMO_SCENARIOS.find((s) => s.id === urlHydration.scenarioId)) ||
  DEMO_SCENARIOS[0];

function buildInitialFleet(count: number, homeHubLabel = 'VIZAG-AP CORE'): FleetVehicle[] {
  const types = ['Box Truck 12T', 'Sprinter Van', 'Heavy Freight 18T'];
  return Array.from({ length: count }, (_, idx) => ({
    id: `TRUCK-${String(idx + 1).padStart(2, '0')}`,
    truckIndex: idx,
    type: types[idx % types.length],
    homeHubLabel,
    maxCapacity: 158,
    fuelType: idx % 3 === 2 ? 'Diesel' : 'CNG / Diesel',
    fuelEfficiencyKmPerL: 6.5,
    status: 'active',
  }));
}

const isWideNav =
  typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;

export const useSimulationStore = create<SimulationStore>((set, get) => ({
  viewMode: urlHydration ? 'simulator' : 'hero',
  activeSection: urlHydration?.domain ? urlHydration.domain : 'overview',
  sidebarOpen: isWideNav,
  activeOverlay: 'none',
  routeViewMode: 'network',
  selectedTruckId: null,
  hiddenTruckIds: [],
  selectedHubId: null,
  hubZoom: 1,
  hubPan: { x: 0, y: 0 },
  showBifurcationStrip: true,
  fuelMode: 'diesel',
  fuelPricePerL: 104.11,
  fuelEfficiencyKmPerL: 6.5,
  avgSpeedKmh: 42,
  stopDwellMin: 8,
  fleet: buildInitialFleet(urlHydration?.assetCount ?? initialScenario.assetCount),
  customGraph: null,
  datasetSource: { kind: 'demo', label: initialScenario.name },
  domain: urlHydration?.domain ?? initialScenario.domainFocus,
  algorithm: 'sqa',
  scenario: initialScenario,
  params: {
    gamma: urlHydration?.gamma ?? 2.4,
    temperature: urlHydration?.temperature ?? 0.45,
    trotterSlices: urlHydration?.trotterSlices ?? 8,
    iterations: 250,
    nodeScale: urlHydration?.nodeScale ?? initialScenario.nodeCount,
    assetCount: urlHydration?.assetCount ?? initialScenario.assetCount,
  },
  status: 'idle',
  fleetPlaying: false,
  comparisonMode: urlHydration?.phaseCurtain !== undefined
    ? urlHydration.phaseCurtain >= 99
      ? 'classical'
      : urlHydration.phaseCurtain <= 1
        ? 'quantum'
        : 'split'
    : 'split',
  phaseCurtain: urlHydration?.phaseCurtain ?? 50,
  truckLocations: buildInitialTruckLocations(initialScenario.id),
  simulateLiveMovement: false,
  armedChaosTool: null,
  disruptions: urlHydration?.disruptions ?? [],
  telemetry: INITIAL_TELEMETRY,
  lastRoutingSummary: null,
  lastSchedulingSummary: null,
  aiModalOpen: false,
  benchmarkModalOpen: false,
  showGhosts: true,
  oscilloscopePinned: false,

  initEngine: () => {
    if (workerInitialized) return;
    workerInitialized = true;
    purgeStaleCachedDatasets();
    annealWorkerClient.subscribe((snap) => {
      set((state) => {
        const nextRouting =
          snap.classicalSolution.kind === 'routing' &&
          snap.quantumSolution.kind === 'routing' &&
          snap.iteration > 0
            ? {
                classicalDistanceKm: snap.classicalSolution.totalDistanceKm,
                quantumDistanceKm: snap.quantumSolution.totalDistanceKm,
                vehicleCapacity: snap.quantumSolution.vehicleCapacity ?? 120,
              }
            : state.lastRoutingSummary;

        const nextScheduling =
          snap.quantumSolution.kind === 'scheduling'
            ? {
                dockConflicts: snap.quantumSolution.dockConflicts,
                onTimeRatePct: snap.quantumSolution.onTimeRatePct,
                dockCount: snap.graph?.docks.length ?? 0,
              }
            : state.lastSchedulingSummary;

        return {
          status: snap.status,
          telemetry: mapSnapshotToTelemetry(snap),
          lastRoutingSummary: nextRouting,
          lastSchedulingSummary: nextScheduling,
        };
      });
    });
    const { domain, scenario, params, disruptions, viewMode } = get();
    annealWorkerClient.initScenario(domain, scenario.id, params, disruptions);
    if (!urlHydration && viewMode === 'simulator') {
      setTimeout(() => {
        if (get().status === 'idle') {
          setSharedFleetPlaying(true);
          set({ fleetPlaying: true });
          annealWorkerClient.start();
        }
      }, 350);
    } else if (!urlHydration && viewMode === 'hero') {
      setTimeout(() => {
        if (get().viewMode === 'hero' && get().status === 'idle') {
          annealWorkerClient.step(35);
        }
      }, 80);
    }
  },

  enterSimulator: (opts) => {
    if (!workerInitialized) {
      get().initEngine();
    }
    const targetDomain = opts?.domain;
    const targetSection = opts?.section ?? targetDomain ?? 'routing';
    if (opts?.autoChaosDemo) {
      const deccan = DEMO_SCENARIOS[0];
      const nextParams: AnnealingParams = {
        ...get().params,
        nodeScale: deccan.nodeCount,
        assetCount: deccan.assetCount,
      };
      set({
        viewMode: 'simulator',
        activeSection: 'routing',
        activeOverlay: 'none',
        aiModalOpen: false,
        benchmarkModalOpen: false,
        scenario: deccan,
        domain: 'routing',
        params: nextParams,
        disruptions: [],
        armedChaosTool: null,
        phaseCurtain: 50,
      });
      annealWorkerClient.initScenario('routing', deccan.id, nextParams, []);
      setTimeout(() => {
        setSharedFleetPlaying(true);
        set({ fleetPlaying: true });
        annealWorkerClient.start();
      }, 150);
      setTimeout(() => {
        if (get().viewMode !== 'simulator') return;
        const floodEvent: DisruptionEvent = {
          id: `flood_corridor-demo-${Date.now()}`,
          type: 'flood_corridor',
          x: 0.44,
          y: 0.48,
          radius: 0.11,
          label: 'FLOOD #1 · ×2.8 COST',
          timestamp: Date.now(),
        };
        set((s) => ({
          disruptions: [...s.disruptions, floodEvent],
          status: 'disrupted',
        }));
        annealWorkerClient.injectDisruption(floodEvent);
      }, 1500);
      return;
    }

    if (targetDomain && targetDomain !== get().domain) {
      const { scenario, params, disruptions, customGraph } = get();
      set({
        viewMode: 'simulator',
        activeSection: targetSection,
        activeOverlay: 'none',
        aiModalOpen: false,
        benchmarkModalOpen: false,
        domain: targetDomain,
        status: 'idle',
      });
      annealWorkerClient.initScenario(targetDomain, scenario.id, params, disruptions, customGraph);
    } else {
      set({
        viewMode: 'simulator',
        activeSection: targetSection,
        activeOverlay: 'none',
        aiModalOpen: false,
        benchmarkModalOpen: false,
      });
    }

    setTimeout(() => {
      if (get().viewMode === 'simulator' && get().status !== 'annealing') {
        setSharedFleetPlaying(true);
        set({ fleetPlaying: true });
        annealWorkerClient.start();
      }
    }, 240);
  },

  returnToHero: () => {
    setSharedFleetPlaying(false);
    annealWorkerClient.pause();
    set({
      viewMode: 'hero',
      fleetPlaying: false,
      activeOverlay: 'none',
      aiModalOpen: false,
      benchmarkModalOpen: false,
    });
  },

  setActiveOverlay: (overlay) =>
    set({
      activeOverlay: overlay,
      aiModalOpen: overlay === 'architect',
      benchmarkModalOpen: overlay === 'benchmark',
    }),

  toggleOverlay: (overlay) => {
    const next = get().activeOverlay === overlay ? 'none' : overlay;
    get().setActiveOverlay(next);
  },

  closeOverlays: () =>
    set({
      activeOverlay: 'none',
      aiModalOpen: false,
      benchmarkModalOpen: false,
    }),

  setDomain: (domain) => {
    if (scaleDebounceTimer) {
      clearTimeout(scaleDebounceTimer);
      scaleDebounceTimer = null;
    }
    const { scenario, params, disruptions, customGraph } = get();
    set({
      domain,
      activeSection: domain,
      status: 'idle',
      selectedTruckId: null,
      hiddenTruckIds: [],
      hubZoom: 1,
      hubPan: { x: 0, y: 0 },
    });
    annealWorkerClient.initScenario(domain, scenario.id, params, disruptions, customGraph);
  },

  setAlgorithm: (algorithm) => set({ algorithm }),

  setScenario: (scenarioId) => {
    if (scaleDebounceTimer) {
      clearTimeout(scaleDebounceTimer);
      scaleDebounceTimer = null;
    }
    stopLiveMoveTimer();
    const found = DEMO_SCENARIOS.find((s) => s.id === scenarioId);
    if (!found) return;
    const nextParams: AnnealingParams = {
      ...get().params,
      nodeScale: found.nodeCount,
      assetCount: found.assetCount,
    };
    const landmarks = getCorridorLandmarks(found.id);
    const depotLabel = landmarks[0]?.label ?? 'VIZAG-AP CORE';
    resetSharedFleetProgress();
    set({
      scenario: found,
      domain: found.domainFocus,
      status: 'idle',
      fleetPlaying: false,
      disruptions: [],
      armedChaosTool: null,
      selectedTruckId: null,
      hiddenTruckIds: [],
      customGraph: null,
      lastRoutingSummary: null,
      lastSchedulingSummary: null,
      datasetSource: { kind: 'demo', label: found.name },
      fleet: buildInitialFleet(found.assetCount, depotLabel),
      truckLocations: buildInitialTruckLocations(found.id),
      simulateLiveMovement: false,
      params: nextParams,
    });
    annealWorkerClient.initScenario(found.domainFocus, found.id, nextParams, []);
  },

  updateParams: (patch) => {
    const prev = get().params;
    const next = { ...prev, ...patch };
    set({ params: next });
    if (patch.nodeScale !== undefined || patch.assetCount !== undefined) {
      if (scaleDebounceTimer) clearTimeout(scaleDebounceTimer);
      scaleDebounceTimer = setTimeout(() => {
        const { domain, scenario, params, disruptions } = get();
        annealWorkerClient.initScenario(domain, scenario.id, params, disruptions);
      }, 120);
    } else {
      annealWorkerClient.updateParams(patch);
    }
  },

  setStatus: (status) => set({ status }),

  setComparisonMode: (mode) =>
    set({
      comparisonMode: mode,
      phaseCurtain: mode === 'classical' ? 100 : mode === 'quantum' ? 0 : 50,
    }),

  setPhaseCurtain: (pct) =>
    set({
      comparisonMode: 'split',
      phaseCurtain: Math.max(5, Math.min(95, pct)),
    }),

  updateTruckLocation: (truckId, patch) =>
    set((state) => {
      const prev =
        state.truckLocations[truckId] ??
        buildInitialTruckLocations(state.scenario.id)[truckId] ?? {
          truckId,
          lat: VIZAG_DEPOT.lat,
          lng: VIZAG_DEPOT.lng,
          locationLabel: VIZAG_DEPOT.label,
          status: 'At Depot' as TruckLiveStatus,
          updatedAt: new Date().toISOString(),
        };
      return {
        truckLocations: {
          ...state.truckLocations,
          [truckId]: {
            ...prev,
            ...patch,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    }),

  setSimulateLiveMovement: (on) => {
    stopLiveMoveTimer();
    set({ simulateLiveMovement: on });
    if (!on) return;

    const advanceOnce = () => {
      liveMoveTick += 1;
      const state = get();
      const snap = annealWorkerClient.getLatestSnapshot();
      const graph = snap?.graph;
      const nodes = graph?.nodes ?? [];
      const depot = nodes[0];
      if (!graph || !depot) return;

      const sol =
        snap?.quantumSolution.kind === 'routing'
          ? snap.quantumSolution
          : snap?.classicalSolution.kind === 'routing'
            ? snap.classicalSolution
            : null;
      const routes = sol?.routes ?? [];
      const nowIso = new Date().toISOString();
      const nextLocs = { ...state.truckLocations };

      for (let idx = 0; idx < 14; idx++) {
        const key = `T${idx + 1}`;
        const prev = nextLocs[key];
        const route = routes[idx] ?? [];
        if (route.length === 0) {
          const [lat, lng] = worldToLatLng(depot.x, depot.y, graph.scenarioId, graph.geoBounds);
          nextLocs[key] = {
            truckId: key,
            lat,
            lng,
            locationLabel: depot.label || 'VIZAG-AP CORE',
            status: prev?.status === 'Loading' ? 'Loading' : 'At Depot',
            updatedAt: nowIso,
          };
          continue;
        }

        const pts: Array<{ x: number; y: number; label: string }> = [
          { x: depot.x, y: depot.y, label: depot.label || 'VIZAG-AP CORE' },
          ...route
            .map((nid) => nodes[nid])
            .filter(Boolean)
            .map((nd) => ({ x: nd.x, y: nd.y, label: nd.label })),
          { x: depot.x, y: depot.y, label: depot.label || 'VIZAG-AP CORE' },
        ];

        const t = ((liveMoveTick * 0.055 + idx * 0.13) % 1 + 1) % 1;
        const scaled = t * (pts.length - 1);
        const segIdx = Math.min(pts.length - 2, Math.floor(scaled));
        const frac = scaled - segIdx;
        const p0 = pts[segIdx];
        const p1 = pts[segIdx + 1];
        const wx = p0.x + (p1.x - p0.x) * frac;
        const wy = p0.y + (p1.y - p0.y) * frac;
        const [lat, lng] = worldToLatLng(wx, wy, graph.scenarioId, graph.geoBounds);

        nextLocs[key] = {
          truckId: key,
          lat,
          lng,
          locationLabel: `En route → ${p1.label}`,
          status: prev?.status === 'Delayed' ? 'Delayed' : 'En Route',
          updatedAt: nowIso,
        };
      }

      set({ truckLocations: nextLocs });
    };

    advanceOnce();
    liveMoveTimer = setInterval(advanceOnce, 1200);
  },

  toggleChaosTool: (tool) =>
    set((state) => ({
      armedChaosTool:
        tool === null ? null : state.armedChaosTool === tool ? null : tool,
      activeOverlay: tool ? 'none' : state.activeOverlay,
    })),

  detonateChaos: (x, y) => {
    const { armedChaosTool, disruptions } = get();
    if (!armedChaosTool) return;
    const countOfType =
      disruptions.filter((d) => d.type === armedChaosTool).length + 1;
    const suffix =
      armedChaosTool === 'flood_corridor'
        ? ' · ×2.8 COST'
        : armedChaosTool === 'demand_spike'
          ? ' · 3× DEM'
          : '';
    const event: DisruptionEvent = {
      id: `${armedChaosTool}-${Date.now()}`,
      type: armedChaosTool,
      x,
      y,
      radius: armedChaosTool === 'hub_outage' ? 0.07 : 0.11,
      label: `${CHAOS_PREFIX[armedChaosTool]} #${countOfType}${suffix}`,
      timestamp: Date.now(),
    };
    set({
      disruptions: [...disruptions, event],
      armedChaosTool: null,
      status: 'disrupted',
    });
    annealWorkerClient.injectDisruption(event);
  },

  removeDisruption: (id) => {
    const next = get().disruptions.filter((d) => d.id !== id);
    set({ disruptions: next });
    annealWorkerClient.removeDisruption(id);
  },

  clearDisruptions: () => {
    set((state) => ({
      disruptions: [],
      status: state.status === 'disrupted' ? 'idle' : state.status,
    }));
    annealWorkerClient.clearDisruptions();
  },

  igniteAnneal: () => {
    setSharedFleetPlaying(true);
    set({ fleetPlaying: true });
    annealWorkerClient.start();
  },

  pauseAnneal: () => {
    setSharedFleetPlaying(false);
    set({ fleetPlaying: false });
    annealWorkerClient.pause();
  },

  resetSimulation: () => {
    stopLiveMoveTimer();
    resetSharedFleetProgress();
    const scenarioId = get().scenario.id;
    set({
      status: 'idle',
      fleetPlaying: false,
      simulateLiveMovement: false,
      truckLocations: buildInitialTruckLocations(scenarioId),
      disruptions: [],
      armedChaosTool: null,
    });
    annealWorkerClient.reset();
  },

  stepSimulation: () => {
    annealWorkerClient.step(10);
  },

  setAiModalOpen: (open) =>
    get().setActiveOverlay(open ? 'architect' : 'none'),
  setBenchmarkModalOpen: (open) =>
    get().setActiveOverlay(open ? 'benchmark' : 'none'),
  setShowGhosts: (showGhosts) => set({ showGhosts }),
  setOscilloscopePinned: (oscilloscopePinned) => set({ oscilloscopePinned }),
  setActiveSection: (activeSection) => {
    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 1024;
    if (
      activeSection === 'routing' ||
      activeSection === 'warehouse' ||
      activeSection === 'scheduling'
    ) {
      if (get().domain !== activeSection) {
        get().setDomain(activeSection);
      } else {
        set({ activeSection });
      }
    } else {
      set({ activeSection });
    }
    if (isNarrow) {
      set({ sidebarOpen: false });
    }
  },
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setRouteViewMode: (routeViewMode) => set({ routeViewMode }),
  setSelectedTruckId: (selectedTruckId) =>
    set((s) => ({
      selectedTruckId: s.selectedTruckId === selectedTruckId ? null : selectedTruckId,
    })),
  toggleTruckVisibility: (truckId) =>
    set((s) => ({
      hiddenTruckIds: s.hiddenTruckIds.includes(truckId)
        ? s.hiddenTruckIds.filter((id) => id !== truckId)
        : [...s.hiddenTruckIds, truckId],
    })),
  setAllTrucksVisible: (visible) => {
    if (visible) {
      set({ hiddenTruckIds: [] });
    } else {
      const count = get().params.assetCount;
      set({ hiddenTruckIds: Array.from({ length: count }, (_, i) => i) });
    }
  },
  setFuelMode: (fuelMode) =>
    set({
      fuelMode,
      fuelPricePerL: fuelMode === 'diesel' ? 104.11 : 9.5,
      fuelEfficiencyKmPerL: fuelMode === 'diesel' ? 6.5 : 1.2,
    }),
  setFuelPricePerL: (fuelPricePerL) =>
    set({ fuelPricePerL: Math.max(1, Math.min(500, fuelPricePerL)) }),
  setFuelEfficiencyKmPerL: (fuelEfficiencyKmPerL) =>
    set({ fuelEfficiencyKmPerL: Math.max(0.5, Math.min(40, fuelEfficiencyKmPerL)) }),
  setSelectedHubId: (selectedHubId) =>
    set((s) => ({
      selectedHubId: s.selectedHubId === selectedHubId ? null : selectedHubId,
    })),
  setHubZoom: (zoom) =>
    set({ hubZoom: Math.max(0.6, Math.min(2.5, Number(zoom.toFixed(2)))) }),
  setHubPan: (hubPan) => set({ hubPan }),
  resetHubView: () => set({ hubZoom: 1, hubPan: { x: 0, y: 0 } }),
  toggleHubOutage: (hubId, x, y, label) => {
    const id = `hub-outage-${hubId}`;
    const exists = get().disruptions.some((d) => d.id === id);
    if (exists) {
      get().removeDisruption(id);
      return;
    }
    const ev: DisruptionEvent = {
      id,
      type: 'hub_outage',
      x,
      y,
      radius: 0.02,
      label: `OUTAGE · ${label}`,
      timestamp: Date.now(),
    };
    set((s) => ({
      disruptions: [...s.disruptions, ev],
      status: 'disrupted',
    }));
    annealWorkerClient.injectDisruption(ev);
  },
  setShowBifurcationStrip: (showBifurcationStrip) => set({ showBifurcationStrip }),

  addShipment: (input) => {
    const state = get();
    const base =
      state.customGraph ??
      annealWorkerClient.getLatestSnapshot()?.graph ??
      generateScenarioGraph(
        state.scenario.id,
        state.params.nodeScale,
        state.params.assetCount,
        state.disruptions
      );
    const nextId = base.nodes.length;
    const newNode: ScenarioNode = {
      id: nextId,
      x: Math.max(0.05, Math.min(0.95, input.x)),
      y: Math.max(0.05, Math.min(0.95, input.y)),
      demand: Math.max(1, Math.round(input.demand)),
      priority: input.priority,
      clusterId: 0,
      windowStart: input.windowStart,
      windowEnd: input.windowEnd,
      serviceTime: 10,
      label: input.label.trim(),
    };
    const nextNodes = [...base.nodes, newNode];
    const nextScale = Math.max(1, nextNodes.length - 1);
    const nextGraph: ScenarioGraph = {
      ...base,
      nodeScale: nextScale,
      nodes: nextNodes,
    };
    const nextParams = { ...state.params, nodeScale: nextScale };
    set({
      customGraph: nextGraph,
      params: nextParams,
      status: 'idle',
      lastRoutingSummary: null,
      lastSchedulingSummary: null,
    });
    annealWorkerClient.initScenario(
      state.domain,
      state.scenario.id,
      nextParams,
      state.disruptions,
      nextGraph
    );
  },

  updateShipment: (id, patch) => {
    const state = get();
    const base =
      state.customGraph ??
      annealWorkerClient.getLatestSnapshot()?.graph ??
      generateScenarioGraph(
        state.scenario.id,
        state.params.nodeScale,
        state.params.assetCount,
        state.disruptions
      );
    const nextNodes = base.nodes.map((nd) =>
      nd.id === id
        ? {
            ...nd,
            ...patch,
            x: patch.x !== undefined ? Math.max(0.05, Math.min(0.95, patch.x)) : nd.x,
            y: patch.y !== undefined ? Math.max(0.05, Math.min(0.95, patch.y)) : nd.y,
          }
        : nd
    );
    const nextGraph: ScenarioGraph = { ...base, nodes: nextNodes };
    set({
      customGraph: nextGraph,
      status: 'idle',
      lastRoutingSummary: null,
      lastSchedulingSummary: null,
    });
    annealWorkerClient.initScenario(
      state.domain,
      state.scenario.id,
      state.params,
      state.disruptions,
      nextGraph
    );
  },

  deleteShipment: (id) => {
    const state = get();
    const base =
      state.customGraph ??
      annealWorkerClient.getLatestSnapshot()?.graph ??
      generateScenarioGraph(
        state.scenario.id,
        state.params.nodeScale,
        state.params.assetCount,
        state.disruptions
      );
    const filtered = base.nodes.filter((nd) => nd.id !== id || nd.isDepot);
    const reindexed = filtered.map((nd, idx) => ({ ...nd, id: idx }));
    const nextScale = Math.max(0, reindexed.length - 1);
    const nextGraph: ScenarioGraph = {
      ...base,
      nodeScale: nextScale,
      nodes: reindexed,
    };
    const nextParams = { ...state.params, nodeScale: nextScale };
    set({
      customGraph: nextGraph,
      params: nextParams,
      status: 'idle',
      lastRoutingSummary: null,
      lastSchedulingSummary: null,
    });
    annealWorkerClient.initScenario(
      state.domain,
      state.scenario.id,
      nextParams,
      state.disruptions,
      nextGraph
    );
  },

  addVehicle: (input) => {
    const state = get();
    const nextIdx = state.fleet.length;
    const newVeh: FleetVehicle = {
      id: input.id.trim() || `TRUCK-${String(nextIdx + 1).padStart(2, '0')}`,
      truckIndex: nextIdx,
      type: input.type,
      homeHubLabel: input.homeHubLabel,
      maxCapacity: Math.max(20, Math.round(input.maxCapacity)),
      fuelType: input.fuelType,
      fuelEfficiencyKmPerL: Math.max(1, input.fuelEfficiencyKmPerL),
      status: 'active',
    };
    const nextFleet = [...state.fleet, newVeh];
    const activeCount = Math.max(
      1,
      nextFleet.filter((v) => v.status === 'active').length
    );
    const nextParams = { ...state.params, assetCount: activeCount };
    set({ fleet: nextFleet, params: nextParams, status: 'idle' });
    annealWorkerClient.initScenario(
      state.domain,
      state.scenario.id,
      nextParams,
      state.disruptions,
      state.customGraph
    );
  },

  updateVehicle: (id, patch) => {
    const state = get();
    const nextFleet = state.fleet.map((v) =>
      v.id === id ? { ...v, ...patch } : v
    );
    const avgEff =
      nextFleet.reduce((s, v) => s + v.fuelEfficiencyKmPerL, 0) /
      Math.max(1, nextFleet.length);
    set({ fleet: nextFleet, fuelEfficiencyKmPerL: Number(avgEff.toFixed(1)) });
  },

  toggleVehicleStatus: (id) => {
    const state = get();
    const nextFleet: FleetVehicle[] = state.fleet.map((v) =>
      v.id === id
        ? { ...v, status: v.status === 'active' ? 'maintenance' : 'active' }
        : v
    );
    const activeCount = Math.max(
      1,
      nextFleet.filter((v) => v.status === 'active').length
    );
    const nextParams = { ...state.params, assetCount: activeCount };
    set({ fleet: nextFleet, params: nextParams, status: 'idle' });
    annealWorkerClient.initScenario(
      state.domain,
      state.scenario.id,
      nextParams,
      state.disruptions,
      state.customGraph
    );
  },

  applyUploadedDataset: (filename, rows) => {
    const state = get();
    const base = generateScenarioGraph(
      state.scenario.id,
      Math.max(rows.length + 1, 10),
      state.params.assetCount,
      state.disruptions
    );
    const rawDepot = base.nodes[0];
    const [defLat, defLng] = worldToLatLng(
      rawDepot.x,
      rawDepot.y,
      state.scenario.id,
      base.geoBounds
    );

    let sumLat = 0;
    let sumLng = 0;
    let allInAp = rows.length > 0;
    for (const r of rows) {
      sumLat += r.lat;
      sumLng += r.lng;
      if (isOutsideAndhraPradesh(r.lat, r.lng)) {
        allInAp = false;
      }
    }
    const meanLat = rows.length > 0 ? sumLat / rows.length : VIZAG_DEPOT.lat;
    const meanLng = rows.length > 0 ? sumLng / rows.length : VIZAG_DEPOT.lng;

    const useVizagHubs = state.scenario.id === 'deccan-monsoon' && allInAp;
    const depotLatLng = useVizagHubs
      ? { lat: VIZAG_DEPOT.lat, lng: VIZAG_DEPOT.lng }
      : {
          lat: allInAp ? defLat : meanLat,
          lng: allInAp ? defLng : meanLng,
        };

    const hubGeoSeeds = useVizagHubs ? VIZAG_AP_HUBS : [];

    const pointsToNormalize = useVizagHubs
      ? [
          depotLatLng,
          ...VIZAG_AP_HUBS.map((h) => ({ lat: h.lat, lng: h.lng })),
          ...rows.map((r) => ({ lat: r.lat, lng: r.lng })),
        ]
      : [depotLatLng, ...rows.map((r) => ({ lat: r.lat, lng: r.lng }))];

    const { coords, bounds } = normalizeDatasetCoordinates(pointsToNormalize);
    const shipOffset = useVizagHubs ? 1 + VIZAG_AP_HUBS.length : 1;

    const depot: ScenarioNode = {
      ...rawDepot,
      label: useVizagHubs ? VIZAG_DEPOT.label : rawDepot.label,
      x: coords[0]?.[0] ?? 0.5,
      y: coords[0]?.[1] ?? 0.5,
    };

    const uploadedNodes: ScenarioNode[] = [
      depot,
      ...rows.map((r, idx) => {
        const [wx, wy] = coords[shipOffset + idx] ?? [0.5, 0.5];
        return {
          id: idx + 1,
          x: wx,
          y: wy,
          demand: Math.max(1, Math.round(r.demand)),
          priority: r.priority,
          clusterId: idx % 4,
          windowStart: r.windowStart,
          windowEnd: r.windowEnd,
          serviceTime: 10,
          label: r.name,
        };
      }),
    ];

    const scaledHubs = useVizagHubs
      ? base.candidateHubs.map((h, hIdx) => {
          const seed = hubGeoSeeds[hIdx];
          const c = coords[1 + hIdx];
          return {
            ...h,
            label: seed ? seed.label : h.label,
            x: c ? c[0] : 0.12 + ((h.x - 0.05) / 0.9) * 0.76,
            y: c ? c[1] : 0.12 + ((h.y - 0.05) / 0.9) * 0.76,
          };
        })
      : base.candidateHubs.map((h) => ({
          ...h,
          x: 0.12 + ((h.x - 0.05) / 0.9) * 0.76,
          y: 0.12 + ((h.y - 0.05) / 0.9) * 0.76,
        }));

    const nextScale = uploadedNodes.length;
    const nextGraph: ScenarioGraph = {
      ...base,
      nodeScale: nextScale,
      nodes: uploadedNodes,
      candidateHubs: scaledHubs,
      geoBounds: bounds,
    };
    const nextParams = { ...state.params, nodeScale: nextScale };
    set({
      customGraph: nextGraph,
      datasetSource: { kind: 'uploaded', filename, rowCount: rows.length },
      params: nextParams,
      status: 'idle',
      lastRoutingSummary: null,
      lastSchedulingSummary: null,
    });
    annealWorkerClient.initScenario(
      state.domain,
      state.scenario.id,
      nextParams,
      state.disruptions,
      nextGraph
    );
  },

  resetToDemoDataset: () => {
    stopLiveMoveTimer();
    const state = get();
    const nextParams = {
      ...state.params,
      nodeScale: state.scenario.nodeCount,
      assetCount: state.scenario.assetCount,
    };
    const landmarks = getCorridorLandmarks(state.scenario.id);
    const depotLabel = landmarks[0]?.label ?? 'VIZAG-AP CORE';
    resetSharedFleetProgress();
    set({
      customGraph: null,
      datasetSource: { kind: 'demo', label: state.scenario.name },
      fleet: buildInitialFleet(state.scenario.assetCount, depotLabel),
      truckLocations: buildInitialTruckLocations(state.scenario.id),
      simulateLiveMovement: false,
      fleetPlaying: false,
      params: nextParams,
      status: 'idle',
      disruptions: [],
      lastRoutingSummary: null,
      lastSchedulingSummary: null,
    });
    annealWorkerClient.initScenario(
      state.domain,
      state.scenario.id,
      nextParams,
      []
    );
  },
}));
