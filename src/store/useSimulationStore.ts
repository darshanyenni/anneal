import { create } from 'zustand';
import { annealWorkerClient } from '@/engine/workerClient';
import { parseStateFromUrl } from '@/utils/urlState';
import type {
  AnnealingParams,
  ChaosTool,
  DisruptionEvent,
  OptimizationDomain,
  ScenarioPreset,
  SimulationStatus,
  SolverAlgorithm,
  TelemetrySnapshot,
  WorkerSnapshot,
} from '@/types/simulation';

export const DEMO_SCENARIOS: ScenarioPreset[] = [
  {
    id: 'deccan-monsoon',
    name: 'Deccan Monsoon Corridor',
    region: 'IN-WEST · 18.52°N 73.85°E',
    nodeCount: 180,
    assetCount: 14,
    domainFocus: 'routing',
    hamiltonianScale: '180×14 QUBO',
  },
  {
    id: 'rotterdam-ruhr',
    name: 'Rotterdam–Ruhr Surge',
    region: 'EU-NL/DE · 51.92°N 4.47°E',
    nodeCount: 240,
    assetCount: 12,
    domainFocus: 'warehouse',
    hamiltonianScale: '240×12 QUBO',
  },
  {
    id: 'tokyo-micro',
    name: 'Tokyo Micro-Fulfillment',
    region: 'JP-KANTO · 35.67°N 139.65°E',
    nodeCount: 320,
    assetCount: 18,
    domainFocus: 'scheduling',
    hamiltonianScale: '320×18 QUBO',
  },
  {
    id: 'pacific-med-air',
    name: 'Pacific Med-Air Relief',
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

interface SimulationStore {
  viewMode: ViewMode;
  domain: OptimizationDomain;
  algorithm: SolverAlgorithm;
  scenario: ScenarioPreset;
  params: AnnealingParams;
  status: SimulationStatus;
  phaseCurtain: number; // 0..100, default 50
  armedChaosTool: ChaosTool | null;
  disruptions: DisruptionEvent[];
  telemetry: TelemetrySnapshot;
  leftRailOpen: boolean;
  rightRailOpen: boolean;
  aiModalOpen: boolean;
  benchmarkModalOpen: boolean;
  showGhosts: boolean;

  initEngine: () => void;
  enterSimulator: (opts?: { domain?: OptimizationDomain; autoChaosDemo?: boolean }) => void;
  returnToHero: () => void;
  setDomain: (domain: OptimizationDomain) => void;
  setAlgorithm: (algorithm: SolverAlgorithm) => void;
  setScenario: (scenarioId: string) => void;
  updateParams: (patch: Partial<AnnealingParams>) => void;
  setStatus: (status: SimulationStatus) => void;
  setPhaseCurtain: (pct: number) => void;
  toggleChaosTool: (tool: ChaosTool | null) => void;
  detonateChaos: (x: number, y: number) => void;
  removeDisruption: (id: string) => void;
  clearDisruptions: () => void;
  igniteAnneal: () => void;
  pauseAnneal: () => void;
  resetSimulation: () => void;
  stepSimulation: () => void;
  setLeftRailOpen: (open: boolean) => void;
  setRightRailOpen: (open: boolean) => void;
  setAiModalOpen: (open: boolean) => void;
  setBenchmarkModalOpen: (open: boolean) => void;
  setShowGhosts: (show: boolean) => void;
}

const CHAOS_PREFIX: Record<ChaosTool, string> = {
  flood_corridor: 'FLOOD',
  hub_outage: 'OUTAGE',
  demand_spike: 'SPIKE',
  dock_strike: 'STRIKE',
};

let workerInitialized = false;
const urlHydration = parseStateFromUrl();
const initialScenario =
  (urlHydration?.scenarioId &&
    DEMO_SCENARIOS.find((s) => s.id === urlHydration.scenarioId)) ||
  DEMO_SCENARIOS[0];

const isWideViewport =
  typeof window !== 'undefined' ? window.innerWidth >= 1280 : true;

export const useSimulationStore = create<SimulationStore>((set, get) => ({
  viewMode: urlHydration ? 'simulator' : 'hero',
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
  phaseCurtain: urlHydration?.phaseCurtain ?? 50,
  armedChaosTool: null,
  disruptions: urlHydration?.disruptions ?? [],
  telemetry: INITIAL_TELEMETRY,
  leftRailOpen: isWideViewport,
  rightRailOpen: isWideViewport,
  aiModalOpen: false,
  benchmarkModalOpen: false,
  showGhosts: true,

  initEngine: () => {
    if (workerInitialized) return;
    workerInitialized = true;
    annealWorkerClient.subscribe((snap) => {
      set({
        status: snap.status,
        telemetry: mapSnapshotToTelemetry(snap),
      });
    });
    const { domain, scenario, params, disruptions, viewMode } = get();
    annealWorkerClient.initScenario(domain, scenario.id, params, disruptions);
    if (!urlHydration && viewMode === 'simulator') {
      setTimeout(() => {
        if (get().status === 'idle') {
          annealWorkerClient.start();
        }
      }, 350);
    }
  },

  enterSimulator: (opts) => {
    if (!workerInitialized) {
      get().initEngine();
    }
    const targetDomain = opts?.domain;
    if (opts?.autoChaosDemo) {
      const deccan = DEMO_SCENARIOS[0];
      const nextParams: AnnealingParams = {
        ...get().params,
        nodeScale: deccan.nodeCount,
        assetCount: deccan.assetCount,
      };
      set({
        viewMode: 'simulator',
        scenario: deccan,
        domain: 'routing',
        params: nextParams,
        disruptions: [],
        armedChaosTool: null,
        phaseCurtain: 50,
      });
      annealWorkerClient.initScenario('routing', deccan.id, nextParams, []);
      setTimeout(() => {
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
      const { scenario, params, disruptions } = get();
      set({ viewMode: 'simulator', domain: targetDomain, status: 'idle' });
      annealWorkerClient.initScenario(targetDomain, scenario.id, params, disruptions);
    } else {
      set({ viewMode: 'simulator' });
    }

    setTimeout(() => {
      if (get().viewMode === 'simulator' && get().status !== 'annealing') {
        annealWorkerClient.start();
      }
    }, 240);
  },

  returnToHero: () => {
    annealWorkerClient.pause();
    set({ viewMode: 'hero' });
  },

  setDomain: (domain) => {
    const { scenario, params, disruptions } = get();
    set({ domain, status: 'idle' });
    annealWorkerClient.initScenario(domain, scenario.id, params, disruptions);
  },

  setAlgorithm: (algorithm) => set({ algorithm }),

  setScenario: (scenarioId) => {
    const found = DEMO_SCENARIOS.find((s) => s.id === scenarioId);
    if (!found) return;
    const nextParams: AnnealingParams = {
      ...get().params,
      nodeScale: found.nodeCount,
      assetCount: found.assetCount,
    };
    set({
      scenario: found,
      domain: found.domainFocus,
      status: 'idle',
      disruptions: [],
      armedChaosTool: null,
      params: nextParams,
    });
    annealWorkerClient.initScenario(found.domainFocus, found.id, nextParams, []);
  },

  updateParams: (patch) => {
    const prev = get().params;
    const next = { ...prev, ...patch };
    set({ params: next });
    if (patch.nodeScale !== undefined || patch.assetCount !== undefined) {
      const { domain, scenario, disruptions } = get();
      annealWorkerClient.initScenario(domain, scenario.id, next, disruptions);
    } else {
      annealWorkerClient.updateParams(patch);
    }
  },

  setStatus: (status) => set({ status }),

  setPhaseCurtain: (pct) =>
    set({ phaseCurtain: Math.max(5, Math.min(95, pct)) }),

  toggleChaosTool: (tool) =>
    set((state) => ({
      armedChaosTool:
        tool === null ? null : state.armedChaosTool === tool ? null : tool,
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
    annealWorkerClient.start();
  },

  pauseAnneal: () => {
    annealWorkerClient.pause();
  },

  resetSimulation: () => {
    set({
      status: 'idle',
      disruptions: [],
      armedChaosTool: null,
    });
    annealWorkerClient.reset();
  },

  stepSimulation: () => {
    annealWorkerClient.step(10);
  },

  setLeftRailOpen: (leftRailOpen) => set({ leftRailOpen }),
  setRightRailOpen: (rightRailOpen) => set({ rightRailOpen }),
  setAiModalOpen: (aiModalOpen) => set({ aiModalOpen }),
  setBenchmarkModalOpen: (benchmarkModalOpen) => set({ benchmarkModalOpen }),
  setShowGhosts: (showGhosts) => set({ showGhosts }),
}));
