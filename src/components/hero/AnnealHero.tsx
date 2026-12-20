import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Cpu,
  Database,
  Info,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
  UserCheck,
} from 'lucide-react';
import {
  Solar2DFallback,
  Solar3DErrorBoundary,
  isSolarWebGLAvailable,
} from '@/components/solar3d/Solar3DErrorBoundary';
import {
  TrueSolar3DViewport,
  type TrueSolarPlanetMetric,
  type TrueSolarSimStage,
} from '@/components/solar3d/TrueSolar3DViewport';
import { buildEnterpriseHubNetwork } from '@/components/hub3d/hubNetworkData';
import { HeaderStatusCluster } from '@/components/layout/HeaderStatusCluster';
import { DockDoorIcon, WarehouseIcon } from '@/components/icons/LogisticsIcons';
import { RoutingSqaSolver } from '@/engine/solvers/routingSqa';
import { SchedulingBifurcationSolver } from '@/engine/solvers/schedulingBifurcation';
import { WarehouseSqaSolver } from '@/engine/solvers/warehouseSqa';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore, type PortalRole } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

const ROLE_CARDS: Array<{
  role: PortalRole;
  title: string;
  subtitle: string;
  detailTitle: string;
  detailPoints: string[];
  accentBorder: string;
  iconBg: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    role: 'admin',
    title: 'Admin',
    subtitle: 'Strategic Control Tower',
    detailTitle: 'Admin · Strategic Control Tower',
    detailPoints: [
      'Solver controls (Classical | Split | Quantum-Inspired)',
      '3D Hub Lattice capacity balancing',
      'Dock clash resolution, incidents & CSV upload',
    ],
    accentBorder: 'border-blue-400/35 hover:border-blue-400/75',
    iconBg: 'bg-blue-600/85',
    icon: ShieldCheck,
  },
  {
    role: 'employee',
    title: 'Employee',
    subtitle: 'Shift Operations',
    detailTitle: 'Employee · Shift Operations',
    detailPoints: [
      'Dense Deliveries & Shipments table',
      'Live tracking (Simulated GPS), quick entry & backup routes',
      'AI Assistant & Incident Reporting',
    ],
    accentBorder: 'border-emerald-400/35 hover:border-emerald-400/75',
    iconBg: 'bg-emerald-600/85',
    icon: UserCheck,
  },
  {
    role: 'driver',
    title: 'Driver',
    subtitle: 'Field Execution',
    detailTitle: 'Driver · Field Execution',
    detailPoints: [
      'Assigned truck capacity ring & numbered stop checklist',
      'Start Trip / Mark Delivered controls',
      'Instant delay & breakdown reporting',
    ],
    accentBorder: 'border-amber-400/35 hover:border-amber-400/75',
    iconBg: 'bg-amber-600/85',
    icon: Navigation,
  },
];

export function AnnealHero() {
  const {
    enterPortal,
    setAdminTab,
    setEmployeeTab,
    navHistory,
    goBack,
    fleet,
    truckLocations,
    incidents,
    params,
    lastRoutingSummary,
    lastSchedulingSummary,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );
  const [orbiting, setOrbiting] = useState(true);
  const [simStage, setSimStage] = useState<TrueSolarSimStage>('idle');
  const [simNonce, setSimNonce] = useState(0);
  const [resetCamNonce, setResetCamNonce] = useState(0);
  const [hintHidden, setHintHidden] = useState(false);
  const [expandedRole, setExpandedRole] = useState<PortalRole | null>(null);
  const [solveMs, setSolveMs] = useState<number | null>(null);
  const [jointMetrics, setJointMetrics] = useState<{
    routeKm: number;
    activeTrucks: number;
    openHubs: number;
    totalHubs: number;
    avgHubUtilPct: number;
    dockConflicts: number;
    dockUtilPct: number;
  } | null>(null);

  const webglSupported = useMemo(() => isSolarWebGLAvailable(), []);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);
  useEffect(() => annealWorkerClient.subscribe((s) => setSnapshot(s)), []);

  const graph = snapshot?.graph;
  const activeTruckCount = fleet.filter((v) => v.status === 'active').length;
  const totalTruckCount = fleet.length;
  const alertsCount =
    incidents.filter((i) => !i.resolved).length +
    Object.values(truckLocations).filter((t) => t.status === 'Delayed').length;

  const hubSummary = useMemo(() => {
    const whSol =
      snapshot?.quantumSolution.kind === 'warehouse' ? snapshot.quantumSolution : null;
    const { hubs } = buildEnterpriseHubNetwork({
      graph,
      solution: whSol,
      densityDemo: false,
    });
    const total = hubs.length || 14;
    const open = hubs.filter((h) => h.status !== 'inactive').length;
    const capSum = hubs.reduce((s, h) => s + h.capacity, 0);
    const invSum = hubs.reduce((s, h) => s + h.inventory, 0);
    const avgUtil = capSum > 0 ? (invSum / capSum) * 100 : 0;
    return { open, total, avgUtil };
  }, [graph, snapshot?.quantumSolution]);

  const routeDistanceKm =
    jointMetrics?.routeKm ??
    lastRoutingSummary?.quantumDistanceKm ??
    (snapshot?.quantumSolution.kind === 'routing'
      ? snapshot.quantumSolution.totalDistanceKm
      : 428.5);
  const openHubs = jointMetrics?.openHubs ?? hubSummary.open;
  const totalHubs = jointMetrics?.totalHubs ?? hubSummary.total;
  const avgHubUtilPct = jointMetrics?.avgHubUtilPct ?? hubSummary.avgUtil;
  const dockConflicts =
    jointMetrics?.dockConflicts ??
    lastSchedulingSummary?.dockConflicts ??
    (snapshot?.quantumSolution.kind === 'scheduling'
      ? snapshot.quantumSolution.dockConflicts
      : 0);
  const dockUtilPct =
    jointMetrics?.dockUtilPct ??
    (snapshot?.quantumSolution.kind === 'scheduling'
      ? snapshot.quantumSolution.dockUtilizationPct
      : 72.4);

  const handleRunJointSimulation = useCallback(() => {
    if (simStage !== 'idle' || !graph) return;
    clearTimers();
    setHintHidden(true);

    // Stage 1: Solar Ignition (0 - 0.5s)
    setSimNonce((n) => n + 1);
    setSimStage('ignition');

    // Stage 2: Shockwave & Energy Arcs (0.5 - 1.3s) + real solver pass
    timersRef.current.push(
      window.setTimeout(() => {
        setSimStage('shockwave');

        const t0 = performance.now();
        const routeSolver = new RoutingSqaSolver(graph, params.trotterSlices);
        let rRes = routeSolver.step(0, params.gamma, params.temperature);
        for (let i = 1; i <= 20; i += 1) {
          rRes = routeSolver.step(i / 20, params.gamma, params.temperature);
        }

        const hubSolver = new WarehouseSqaSolver(graph, params.trotterSlices);
        let hRes = hubSolver.step(0, params.gamma, params.temperature);
        for (let i = 1; i <= 20; i += 1) {
          hRes = hubSolver.step(i / 20, params.gamma, params.temperature);
        }

        const schedSolver = new SchedulingBifurcationSolver(graph);
        let sRes = schedSolver.step(0, params.gamma, params.temperature, 20);
        for (let i = 1; i <= 20; i += 1) {
          sRes = schedSolver.step(i / 20, params.gamma, params.temperature, 20);
        }

        const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
        const capTotal = Object.values(hRes.solution.hubCapacities).reduce(
          (s, v) => s + v,
          0
        );
        const loadTotal = Object.values(hRes.solution.hubLoads).reduce(
          (s, v) => s + v,
          0
        );

        setJointMetrics({
          routeKm: rRes.solution.totalDistanceKm,
          activeTrucks: rRes.solution.routes.filter((r) => r.length > 0).length,
          openHubs: hRes.solution.activeHubIds.length,
          totalHubs: graph.candidateHubs.length,
          avgHubUtilPct: capTotal > 0 ? (loadTotal / capTotal) * 100 : avgHubUtilPct,
          dockConflicts: sRes.solution.dockConflicts,
          dockUtilPct: sRes.solution.dockUtilizationPct,
        });
        setSolveMs(elapsedMs);
        annealWorkerClient.step(15);
      }, 500)
    );

    // Stage 3: Warp Orbit & Alignment (1.3 - 2.3s)
    timersRef.current.push(
      window.setTimeout(() => {
        setSimStage('warp');
      }, 1300)
    );

    // Stage 4: Settle & Live Readout (2.3 - 3.0s)
    timersRef.current.push(
      window.setTimeout(() => {
        setSimStage('settle');
      }, 2300)
    );

    timersRef.current.push(
      window.setTimeout(() => {
        setSimStage('idle');
      }, 3000)
    );
  }, [simStage, graph, clearTimers, params, avgHubUtilPct]);

  const planetMetrics = useMemo<[TrueSolarPlanetMetric, TrueSolarPlanetMetric, TrueSolarPlanetMetric]>(
    () => [
      {
        id: 'routes',
        title: 'Route Planner',
        chip: `${routeDistanceKm.toFixed(0)} km`,
        detailLine: `${jointMetrics?.activeTrucks ?? activeTruckCount} active trucks`,
        deltaText: `Updated · ${solveMs ?? 0} ms`,
        accentHex: '#38BDF8',
        tone: 'cyan',
        onClick: () => enterPortal('admin', { domain: 'routing', section: 'routing' }),
      },
      {
        id: 'hubs',
        title: 'Hub Lattice',
        chip: `${openHubs}/${totalHubs} Open`,
        detailLine: `${avgHubUtilPct.toFixed(1)}% utilization`,
        deltaText: `Balanced · ${solveMs ?? 0} ms`,
        accentHex: '#A78BFA',
        tone: 'violet',
        onClick: () => enterPortal('admin', { domain: 'warehouse', section: 'warehouse' }),
      },
      {
        id: 'docks',
        title: 'Dock Schedule',
        chip:
          dockConflicts === 0
            ? `${dockUtilPct.toFixed(0)}% · 0 Conflicts`
            : `${dockConflicts} Conflict${dockConflicts === 1 ? '' : 's'}`,
        detailLine: `${dockUtilPct.toFixed(1)}% bay utilization`,
        deltaText: `${dockConflicts} clashes · ${solveMs ?? 0} ms`,
        accentHex: dockConflicts === 0 ? '#10B981' : '#EF4444',
        tone: dockConflicts === 0 ? 'emerald' : 'red',
        onClick: () => enterPortal('admin', { domain: 'scheduling', section: 'scheduling' }),
      },
    ],
    [
      routeDistanceKm,
      jointMetrics?.activeTrucks,
      activeTruckCount,
      openHubs,
      totalHubs,
      avgHubUtilPct,
      dockConflicts,
      dockUtilPct,
      solveMs,
      enterPortal,
    ]
  );

  const isSimulating = simStage !== 'idle';

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#01030A] text-slate-100 select-none">
      {/* FULL-VIEWPORT THREE.JS 3D SOLAR SYSTEM */}
      <div className="absolute inset-0 z-0">
        {webglSupported ? (
          <Solar3DErrorBoundary
            fallback={
              <Solar2DFallback
                onSelectRoute={planetMetrics[0].onClick}
                onSelectHub={planetMetrics[1].onClick}
                onSelectDock={planetMetrics[2].onClick}
                onSimulate={handleRunJointSimulation}
                reason="3D rendering encountered an error — displaying 2D orbital schematic"
              />
            }
          >
            <TrueSolar3DViewport
              planets={planetMetrics}
              openHubsRatio={totalHubs > 0 ? openHubs / totalHubs : 1}
              orbiting={orbiting}
              simStage={simStage}
              simNonce={simNonce}
              resetCamNonce={resetCamNonce}
              solveMs={solveMs}
              onSimulate={handleRunJointSimulation}
              onUserInteract={() => setHintHidden(true)}
            />
          </Solar3DErrorBoundary>
        ) : (
          <Solar2DFallback
            onSelectRoute={planetMetrics[0].onClick}
            onSelectHub={planetMetrics[1].onClick}
            onSelectDock={planetMetrics[2].onClick}
            onSimulate={handleRunJointSimulation}
          />
        )}
      </div>

      {/* SLIM TOP BAR (z-50 so notification bell dropdown is always unobstructed) */}
      <header className="relative z-50 px-3 sm:px-5 pt-2.5 pointer-events-none">
        <div className="pointer-events-auto max-w-7xl mx-auto h-[48px] rounded-xl border border-slate-400/18 bg-[#040A1E]/72 backdrop-blur-md px-3 flex items-center justify-between gap-2 shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
          {/* Left: Back (optional) + NEXUS Wordmark */}
          <div className="flex items-center gap-2 min-w-0">
            {navHistory.length > 0 && (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex items-center gap-1 h-7 rounded-lg border border-slate-400/25 bg-[#0B1528]/80 px-2 font-mono text-[10px] font-semibold text-sky-300 hover:border-sky-400 cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-3 w-3" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}
            <div className="h-7 w-7 rounded-lg border border-amber-300/45 bg-gradient-to-br from-amber-500/80 to-orange-700/80 flex items-center justify-center shrink-0">
              <Cpu className="h-3.5 w-3.5 text-amber-50" />
            </div>
            <span className="font-display font-bold text-[15px] tracking-[0.06em] text-slate-50">
              NEXUS
            </span>
          </div>

          {/* Center: Compact Context Pill + Sample/Simulated Chip */}
          <div className="hidden lg:inline-flex items-center gap-2 rounded-full border border-slate-400/18 bg-[#01030A]/65 px-3 py-1 font-mono text-[10px]">
            <span className="text-slate-200">
              Visakhapatnam AP · Quantum-Inspired Sim
            </span>
            <span className="h-3 w-px bg-slate-600/70" />
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Database className="h-3 w-3" />
              Sample / Simulated Data
            </span>
          </div>

          {/* Right: Simulate, Orbit/Pause, Reset Camera, Notification Bell */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRunJointSimulation}
              disabled={isSimulating || !graph}
              className="inline-flex items-center gap-1 h-7 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] px-2.5 font-mono text-[10px] font-semibold text-white transition-colors cursor-pointer disabled:opacity-65"
            >
              <Sparkles className={cn('h-3 w-3', isSimulating && 'animate-spin')} />
              <span>{isSimulating ? 'Simulating...' : 'Simulate'}</span>
            </button>

            <button
              type="button"
              onClick={() => setOrbiting((v) => !v)}
              aria-label={orbiting ? 'Pause Orbit' : 'Resume Orbit'}
              className={cn(
                'inline-flex items-center gap-1 h-7 rounded-lg border px-2 font-mono text-[10px] font-medium transition-colors cursor-pointer',
                orbiting
                  ? 'border-sky-400/35 bg-sky-500/12 text-sky-200'
                  : 'border-slate-500/40 bg-slate-800/70 text-slate-300'
              )}
            >
              {orbiting ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              <span className="hidden sm:inline">{orbiting ? 'Orbit' : 'Paused'}</span>
            </button>

            <button
              type="button"
              onClick={() => setResetCamNonce((n) => n + 1)}
              title="Reset Camera"
              aria-label="Reset Camera"
              className="inline-flex items-center gap-1 h-7 rounded-lg border border-slate-400/20 bg-[#0B1528]/75 px-2 font-mono text-[10px] text-slate-200 hover:border-sky-400/60 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden md:inline">Reset Camera</span>
            </button>

            <HeaderStatusCluster compact />
          </div>
        </div>
      </header>

      {/* SLEEK BOTTOM DOCK (leaves center ~70%+ completely open for the 3D Solar System) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 sm:px-5 pb-2.5 flex flex-col items-center gap-2">
        {/* Subtle Interaction Hint (fades after interaction) */}
        <div
          className={cn(
            'rounded-full border border-slate-400/14 bg-[#01030A]/60 px-3 py-1 font-mono text-[9.5px] text-slate-300/85 backdrop-blur-sm transition-opacity duration-500 text-center',
            hintHidden ? 'opacity-0' : 'opacity-100'
          )}
        >
          Drag to Orbit 3D · Scroll to Zoom · Click Sun to Simulate · Click Planet to Open
        </div>

        {/* One Slim Live-Status Strip */}
        <div className="pointer-events-auto max-w-2xl w-full rounded-xl border border-slate-400/18 bg-[#040A1E]/74 backdrop-blur-md px-2 py-1 grid grid-cols-2 sm:grid-cols-4 gap-1 font-mono text-[10px] tabular-nums">
          <button
            type="button"
            onClick={() => {
              setEmployeeTab('assigned-trucks');
              enterPortal('employee');
            }}
            className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 hover:bg-white/5 cursor-pointer"
          >
            <Truck className="h-3 w-3 text-sky-400 shrink-0" />
            <span className="text-slate-400">Trucks</span>
            <span className="font-bold text-slate-100">
              {activeTruckCount}/{totalTruckCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAdminTab('incidents');
              enterPortal('admin');
            }}
            className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 hover:bg-white/5 cursor-pointer"
          >
            <AlertTriangle
              className={cn(
                'h-3 w-3 shrink-0',
                alertsCount === 0 ? 'text-emerald-400' : 'text-amber-400'
              )}
            />
            <span className="text-slate-400">Alerts</span>
            <span
              className={cn(
                'font-bold',
                alertsCount === 0 ? 'text-emerald-300' : 'text-amber-300'
              )}
            >
              {alertsCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              enterPortal('admin', { domain: 'warehouse', section: 'warehouse' })
            }
            className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 hover:bg-white/5 cursor-pointer"
          >
            <WarehouseIcon className="h-3 w-3 text-violet-400 shrink-0" />
            <span className="text-slate-400">Open Hubs</span>
            <span className="font-bold text-violet-200">
              {openHubs}/{totalHubs}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              enterPortal('admin', { domain: 'scheduling', section: 'scheduling' })
            }
            className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 hover:bg-white/5 cursor-pointer"
          >
            <DockDoorIcon
              className={cn(
                'h-3 w-3 shrink-0',
                dockConflicts === 0 ? 'text-emerald-400' : 'text-red-400'
              )}
            />
            <span className="text-slate-400">Conflicts</span>
            <span
              className={cn(
                'font-bold',
                dockConflicts === 0 ? 'text-emerald-300' : 'text-red-300'
              )}
            >
              {dockConflicts}
            </span>
          </button>
        </div>

        {/* 3 Compact Frosted Role Portal Cards (with Hover/Focus/Toggle Feature Popover) */}
        <div className="pointer-events-auto max-w-4xl w-full grid grid-cols-1 sm:grid-cols-3 gap-2">
          {ROLE_CARDS.map((card) => {
            const Icon = card.icon;
            const isExpanded = expandedRole === card.role;
            return (
              <div
                key={card.role}
                className="relative group"
                onMouseEnter={() => setExpandedRole(card.role)}
                onMouseLeave={() =>
                  setExpandedRole((prev) => (prev === card.role ? null : prev))
                }
              >
                {/* Hover / Focus / Expand Feature Elaboration Popover */}
                {isExpanded && (
                  <div className="absolute bottom-[calc(100%+8px)] left-0 right-0 z-40 rounded-xl border border-slate-400/24 bg-[#071124]/95 p-3 backdrop-blur-md shadow-[0_14px_32px_rgba(0,0,0,0.65)] space-y-1.5">
                    <div className="font-mono text-[10px] font-semibold text-sky-300">
                      {card.detailTitle}
                    </div>
                    <ul className="space-y-1">
                      {card.detailPoints.map((pt) => (
                        <li
                          key={pt}
                          className="flex items-start gap-1.5 text-[10.5px] text-slate-300 leading-snug"
                        >
                          <span className="mt-1 h-1 w-1 rounded-full bg-sky-400 shrink-0" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div
                  className={cn(
                    'rounded-xl border bg-[#040A1E]/78 backdrop-blur-md px-3 py-2 flex items-center justify-between gap-2 transition-colors shadow-[0_10px_24px_rgba(0,0,0,0.5)]',
                    card.accentBorder
                  )}
                >
                  <button
                    type="button"
                    onClick={() => enterPortal(card.role)}
                    className="flex-1 flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <div
                      className={cn(
                        'h-8 w-8 rounded-lg flex items-center justify-center shrink-0',
                        card.iconBg
                      )}
                    >
                      <Icon className="h-4 w-4 text-white" />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <div className="font-display text-[13px] font-bold text-slate-50 truncate">
                        {card.title}
                      </div>
                      <div className="font-mono text-[9.5px] text-slate-400 truncate">
                        {card.subtitle}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedRole(isExpanded ? null : card.role);
                      }}
                      aria-label={`View ${card.title} features`}
                      className="h-6 w-6 rounded-md border border-slate-500/35 bg-slate-800/60 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Info className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => enterPortal(card.role)}
                      className="inline-flex items-center gap-0.5 h-6 rounded-md px-1.5 font-mono text-[10px] font-semibold text-slate-200 hover:text-white cursor-pointer"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
