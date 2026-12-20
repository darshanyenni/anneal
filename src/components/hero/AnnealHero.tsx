import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Cpu,
  LayoutGrid,
  Navigation,
  Orbit,
  Pause,
  Play,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import { QuantumNetwork3DBackground } from '@/components/hero/QuantumNetwork3DBackground';
import {
  SolarOrbitalStage,
  type SolarPlanetData,
} from '@/components/hero/SolarOrbitalStage';
import { HeaderStatusCluster } from '@/components/layout/HeaderStatusCluster';
import { DockDoorIcon, WarehouseIcon } from '@/components/icons/LogisticsIcons';
import { RoutingSqaSolver } from '@/engine/solvers/routingSqa';
import { SchedulingBifurcationSolver } from '@/engine/solvers/schedulingBifurcation';
import { WarehouseSqaSolver } from '@/engine/solvers/warehouseSqa';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore, type PortalRole } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

const ROLE_PILLS: Array<{
  role: PortalRole;
  title: string;
  subtitle: string;
  accentHex: string;
  borderClass: string;
  iconBg: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    role: 'admin',
    title: 'Admin',
    subtitle: 'Control Tower',
    accentHex: '#1E6BFF',
    borderClass: 'border-[#1E6BFF]/40 hover:border-[#00D8FF]/80',
    iconBg: 'from-[#0B2C7A] to-[#1E6BFF]',
    icon: ShieldCheck,
  },
  {
    role: 'employee',
    title: 'Employee',
    subtitle: 'Live Operations',
    accentHex: '#00D8FF',
    borderClass: 'border-[#00D8FF]/40 hover:border-[#00E58F]/80',
    iconBg: 'from-[#082F49] to-[#0284C7]',
    icon: UserCheck,
  },
  {
    role: 'driver',
    title: 'Driver',
    subtitle: 'My Route Stops',
    accentHex: '#FF8C1A',
    borderClass: 'border-[#FF8C1A]/40 hover:border-[#FFB366]/80',
    iconBg: 'from-[#7C2D12] to-[#FF8C1A]',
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
  const [viewAsCards, setViewAsCards] = useState(false);
  const [boomNonce, setBoomNonce] = useState(0);
  const [jointSolving, setJointSolving] = useState(false);
  const [jointSolveMs, setJointSolveMs] = useState<number | null>(null);
  const [jointMetrics, setJointMetrics] = useState<{
    routeKm: number;
    routePrevKm: number;
    activeTrucks: number;
    openHubs: number;
    totalHubs: number;
    peakHubPct: number;
    dockConflicts: number;
    dockUtilPct: number;
  } | null>(null);

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const graph = snapshot?.graph;
  const activeTruckCount = fleet.filter((v) => v.status === 'active').length;
  const totalTruckCount = fleet.length;

  const delayedCount = useMemo(
    () => Object.values(truckLocations).filter((t) => t.status === 'Delayed').length,
    [truckLocations]
  );
  const openIncidentCount = useMemo(
    () => incidents.filter((inc) => !inc.resolved).length,
    [incidents]
  );
  const alertsTotal = delayedCount + openIncidentCount;

  const routeDistanceKm =
    jointMetrics?.routeKm ??
    lastRoutingSummary?.quantumDistanceKm ??
    (snapshot?.quantumSolution.kind === 'routing'
      ? snapshot.quantumSolution.totalDistanceKm
      : 428.5);
  const classicalDistanceKm =
    lastRoutingSummary?.classicalDistanceKm ??
    (snapshot?.classicalSolution.kind === 'routing'
      ? snapshot.classicalSolution.totalDistanceKm
      : routeDistanceKm);
  const routeSavedPct =
    classicalDistanceKm > 0
      ? Math.max(0, ((classicalDistanceKm - routeDistanceKm) / classicalDistanceKm) * 100)
      : 0;

  const totalHubs = graph?.candidateHubs?.length ?? 14;
  const openHubs =
    jointMetrics?.openHubs ??
    (snapshot?.quantumSolution.kind === 'warehouse'
      ? snapshot.quantumSolution.activeHubIds.length
      : Math.max(1, totalHubs - 2));
  const peakHubPct =
    jointMetrics?.peakHubPct ??
    (snapshot?.quantumSolution.kind === 'warehouse'
      ? snapshot.quantumSolution.maxHubLoadPct
      : 82.4);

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
      : 78.6);

  const handleRunJointSimulation = useCallback(() => {
    if (jointSolving || !graph) return;
    const prevKm = routeDistanceKm;
    setJointSolving(true);
    setBoomNonce((n) => n + 1);

    window.setTimeout(() => {
      const t0 = performance.now();

      // 1. Route Optimization (SQA)
      const routeSolver = new RoutingSqaSolver(graph, params.trotterSlices);
      let rRes = routeSolver.step(0, params.gamma, params.temperature);
      for (let i = 1; i <= 20; i += 1) {
        rRes = routeSolver.step(i / 20, params.gamma, params.temperature);
      }

      // 2. Warehouse Allocation (SQA)
      const hubSolver = new WarehouseSqaSolver(graph, params.trotterSlices);
      let hRes = hubSolver.step(0, params.gamma, params.temperature);
      for (let i = 1; i <= 20; i += 1) {
        hRes = hubSolver.step(i / 20, params.gamma, params.temperature);
      }

      // 3. Supply Chain Scheduling (Simulated Bifurcation)
      const schedSolver = new SchedulingBifurcationSolver(graph);
      let sRes = schedSolver.step(0, params.gamma, params.temperature, 20);
      for (let i = 1; i <= 20; i += 1) {
        sRes = schedSolver.step(i / 20, params.gamma, params.temperature, 20);
      }

      const elapsedMs = Math.max(1, Math.round(performance.now() - t0));

      setJointMetrics({
        routeKm: rRes.solution.totalDistanceKm,
        routePrevKm: prevKm,
        activeTrucks: rRes.solution.routes.filter((r) => r.length > 0).length,
        openHubs: hRes.solution.activeHubIds.length,
        totalHubs: graph.candidateHubs.length,
        peakHubPct: hRes.solution.maxHubLoadPct,
        dockConflicts: sRes.solution.dockConflicts,
        dockUtilPct: sRes.solution.dockUtilizationPct,
      });
      setJointSolveMs(elapsedMs);
      setJointSolving(false);
      annealWorkerClient.step(15);
    }, 30);
  }, [jointSolving, graph, params, routeDistanceKm]);

  const routeDeltaLabel = useMemo(() => {
    if (jointSolveMs === null) return '';
    if (routeSavedPct > 0.1) return `−${routeSavedPct.toFixed(1)}% · ${jointSolveMs} ms`;
    const diff = jointMetrics ? jointMetrics.routeKm - jointMetrics.routePrevKm : 0;
    const sign = diff >= 0 ? '+' : '';
    return `${sign}${diff.toFixed(0)} km · ${jointSolveMs} ms`;
  }, [jointSolveMs, routeSavedPct, jointMetrics]);

  const routesData: SolarPlanetData = useMemo(
    () => ({
      id: 'routes',
      title: 'Routes',
      chip:
        routeSavedPct > 0.1
          ? `${routeDistanceKm.toFixed(0)} km · −${routeSavedPct.toFixed(0)}%`
          : `${routeDistanceKm.toFixed(0)} km`,
      chipTone: 'cyan',
      deltaText: routeDeltaLabel,
      accentHex: '#00D8FF',
      glowRgba: 'rgba(0, 216, 255, 0.55)',
      orbBg:
        'radial-gradient(circle at 35% 30%, #38BDF8 0%, #1E6BFF 52%, #0B2C7A 100%)',
      onClick: () => enterPortal('admin', { domain: 'routing', section: 'routing' }),
    }),
    [routeDistanceKm, routeSavedPct, routeDeltaLabel, enterPortal]
  );

  const hubsData: SolarPlanetData = useMemo(
    () => ({
      id: 'hubs',
      title: 'Hubs',
      chip: `${openHubs}/${totalHubs} Open`,
      chipTone: 'violet',
      deltaText: `Peak ${peakHubPct.toFixed(0)}% · ${jointSolveMs ?? 0} ms`,
      accentHex: '#A78BFA',
      glowRgba: 'rgba(124, 58, 237, 0.58)',
      orbBg:
        'radial-gradient(circle at 35% 30%, #C4B5FD 0%, #7C3AED 54%, #2E1065 100%)',
      onClick: () => enterPortal('admin', { domain: 'warehouse', section: 'warehouse' }),
    }),
    [openHubs, totalHubs, peakHubPct, jointSolveMs, enterPortal]
  );

  const docksData: SolarPlanetData = useMemo(
    () => ({
      id: 'docks',
      title: 'Docks',
      chip:
        dockConflicts === 0
          ? '0 Conflicts'
          : `${dockConflicts} Conflict${dockConflicts > 1 ? 's' : ''}`,
      chipTone: dockConflicts === 0 ? 'emerald' : 'red',
      deltaText: `Util ${dockUtilPct.toFixed(0)}% · ${jointSolveMs ?? 0} ms`,
      accentHex: dockConflicts === 0 ? '#00E58F' : '#FF8C1A',
      glowRgba:
        dockConflicts === 0
          ? 'rgba(0, 229, 143, 0.52)'
          : 'rgba(255, 140, 26, 0.58)',
      orbBg:
        dockConflicts === 0
          ? 'radial-gradient(circle at 35% 30%, #6EE7B7 0%, #00C878 52%, #052E2B 100%)'
          : 'radial-gradient(circle at 35% 30%, #FDBA74 0%, #FF8C1A 52%, #7C2D12 100%)',
      onClick: () => enterPortal('admin', { domain: 'scheduling', section: 'scheduling' }),
    }),
    [dockConflicts, dockUtilPct, jointSolveMs, enterPortal]
  );

  return (
    <div className="nexus-midnight-bg relative min-h-[100dvh] w-full overflow-x-hidden flex flex-col text-[var(--ink-primary)] select-none">
      {/* Lightweight 3D Space Background (Drifting Grid + Depth Starfield + BOOM Burst) */}
      <QuantumNetwork3DBackground boomNonce={boomNonce} />

      {/* Minimal Floating Glass Top Bar */}
      <header className="relative z-40 px-4 sm:px-6 pt-3 shrink-0">
        <div className="nexus-glass-panel max-w-6xl mx-auto h-[52px] rounded-2xl border border-[#38BDF8]/25 px-3.5 sm:px-5 flex items-center justify-between gap-2 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
          {/* Left: Back (optional) + NEXUS Emblem */}
          <div className="flex items-center gap-2.5 min-w-0">
            {navHistory.length > 0 && (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex items-center gap-1 h-8 rounded-lg border border-[#00D8FF]/45 bg-[#1E6BFF]/15 px-2.5 font-mono text-[10.5px] font-semibold text-[#00D8FF] hover:bg-[#1E6BFF]/25 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}
            <div className="h-8 w-8 rounded-lg border border-[#00D8FF]/45 bg-gradient-to-br from-[#0B2C7A] to-[#1E6BFF]/70 flex items-center justify-center shadow-[0_0_16px_rgba(0,216,255,0.4)] shrink-0">
              <Cpu className="h-4 w-4 text-[#00D8FF]" />
            </div>
            <span className="font-display font-bold text-[16px] tracking-[0.04em] text-[var(--ink-primary)]">
              NEXUS
            </span>
          </div>

          {/* Center: Tiny Live Pill */}
          <div className="hidden lg:inline-flex items-center gap-2 rounded-full border border-[#00D8FF]/30 bg-[#04081A]/65 px-3 py-1 font-mono text-[10px] font-semibold text-[#BAE6FD]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00E58F] shadow-[0_0_8px_#00E58F]" />
            <span>Visakhapatnam AP · Quantum-Inspired Sim</span>
          </div>

          {/* Right: Orbit/Pause + View as Cards + Notification Bell */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!viewAsCards && (
              <button
                type="button"
                onClick={() => setOrbiting((v) => !v)}
                aria-label={orbiting ? 'Pause Orbit' : 'Resume Orbit'}
                className={cn(
                  'inline-flex items-center gap-1.5 h-8 rounded-lg border px-2.5 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer',
                  orbiting
                    ? 'border-[#00D8FF]/40 bg-[#00D8FF]/12 text-[#00D8FF] hover:bg-[#00D8FF]/20'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                )}
              >
                {orbiting ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">{orbiting ? 'Orbit' : 'Paused'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setViewAsCards((v) => !v)}
              aria-label={viewAsCards ? 'Switch to Orbital View' : 'View as Cards'}
              className={cn(
                'inline-flex items-center gap-1.5 h-8 rounded-lg border px-2.5 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer',
                viewAsCards
                  ? 'border-[#A78BFA]/55 bg-[#7C3AED]/20 text-[#C4B5FD]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              )}
            >
              {viewAsCards ? (
                <Orbit className="h-3.5 w-3.5" />
              ) : (
                <LayoutGrid className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {viewAsCards ? 'Orbit View' : 'View as Cards'}
              </span>
            </button>

            <HeaderStatusCluster compact />
          </div>
        </div>
      </header>

      {/* Main Solar-System Operations Stage */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col justify-between gap-4">
        {/* One Calm Line Above Orbital Stage */}
        <div className="text-center pt-1">
          <h1 className="font-display font-semibold text-lg sm:text-2xl tracking-[-0.02em] text-[var(--ink-primary)]">
            Routes, hubs &amp; docks{' '}
            <span className="bg-gradient-to-r from-[#60A5FA] via-[#00D8FF] to-[#00E58F] bg-clip-text text-transparent">
              — unified in real time.
            </span>
          </h1>
        </div>

        {/* Centerpiece 3D Solar-System Orbital Stage */}
        <div className="flex-1 flex flex-col justify-center">
          <SolarOrbitalStage
            routesData={routesData}
            hubsData={hubsData}
            docksData={docksData}
            orbiting={orbiting}
            viewAsCards={viewAsCards}
            boomNonce={boomNonce}
            isSimulating={jointSolving}
            solveMs={jointSolveMs}
            onSimulate={handleRunJointSimulation}
          />
        </div>

        {/* Bottom Dock: Instant-Clarity Live Status Strip + 3 Minimal 3D Role Pills */}
        <div className="space-y-3 pb-1">
          {/* Employee Instant-Clarity Live Status Bar (4 clickable items) */}
          <div className="nexus-glass-panel max-w-3xl mx-auto rounded-xl border border-[#38BDF8]/25 px-2 py-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setEmployeeTab('assigned-trucks');
                enterPortal('employee');
              }}
              className="flex items-center justify-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <Truck className="h-3.5 w-3.5 text-[#00D8FF] shrink-0" />
              <div className="text-left leading-tight">
                <div className="font-mono text-[8.5px] uppercase text-[var(--ink-muted)]">
                  Active Trucks
                </div>
                <div className="font-tabular text-[12px] font-bold text-[var(--ink-primary)]">
                  {activeTruckCount}/{totalTruckCount}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setAdminTab('incidents');
                enterPortal('admin');
              }}
              className="flex items-center justify-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <AlertTriangle
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  alertsTotal === 0 ? 'text-[#00E58F]' : 'text-[#FF8C1A]'
                )}
              />
              <div className="text-left leading-tight">
                <div className="font-mono text-[8.5px] uppercase text-[var(--ink-muted)]">
                  Alerts / Delayed
                </div>
                <div
                  className={cn(
                    'font-tabular text-[12px] font-bold',
                    alertsTotal === 0 ? 'text-[#00E58F]' : 'text-[#FF8C1A]'
                  )}
                >
                  {alertsTotal}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                enterPortal('admin', { domain: 'warehouse', section: 'warehouse' })
              }
              className="flex items-center justify-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <WarehouseIcon className="h-3.5 w-3.5 text-[#A78BFA] shrink-0" />
              <div className="text-left leading-tight">
                <div className="font-mono text-[8.5px] uppercase text-[var(--ink-muted)]">
                  Open Hubs
                </div>
                <div className="font-tabular text-[12px] font-bold text-[#C4B5FD]">
                  {openHubs}/{totalHubs}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                enterPortal('admin', { domain: 'scheduling', section: 'scheduling' })
              }
              className="flex items-center justify-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <DockDoorIcon
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  dockConflicts === 0 ? 'text-[#00E58F]' : 'text-[#FCA5A5] animate-pulse'
                )}
              />
              <div className="text-left leading-tight">
                <div className="font-mono text-[8.5px] uppercase text-[var(--ink-muted)]">
                  Dock Conflicts
                </div>
                <div
                  className={cn(
                    'font-tabular text-[12px] font-bold',
                    dockConflicts === 0
                      ? 'text-[#00E58F]'
                      : 'text-[#FCA5A5] animate-pulse'
                  )}
                >
                  {dockConflicts}
                </div>
              </div>
            </button>
          </div>

          {/* 3 Minimal Elevated 3D Role Pills */}
          <div className="max-w-3xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {ROLE_PILLS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => enterPortal(item.role)}
                  className={cn(
                    'nexus-role-pill-3d nexus-glass-panel group rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 cursor-pointer text-left shadow-[0_14px_28px_-14px_rgba(0,0,0,0.75)]',
                    item.borderClass
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        'h-9 w-9 rounded-xl bg-gradient-to-br flex items-center justify-center shrink-0 border border-white/20',
                        item.iconBg
                      )}
                      style={{ boxShadow: `0 0 18px -4px ${item.accentHex}` }}
                    >
                      <Icon className="h-4 w-4 text-white" />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <div className="font-display text-[14.5px] font-bold text-[var(--ink-primary)] truncate">
                        {item.title}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--ink-secondary)] truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)] group-hover:translate-x-0.5 transition-all shrink-0"
                    style={{ color: undefined }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
