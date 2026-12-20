import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Cpu,
  Navigation,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Truck,
  UserCheck,
} from 'lucide-react';
import { QuantumNetwork3DBackground } from '@/components/hero/QuantumNetwork3DBackground';
import {
  SolarOrbitalStage,
  type SolarPlanetData,
  type SolarSimStage,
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
  const [simStage, setSimStage] = useState<SolarSimStage>('idle');
  const [simNonce, setSimNonce] = useState(0);
  const [boomNonce, setBoomNonce] = useState(0);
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

  const timersRef = useRef<number[]>([]);
  const clearSimTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearSimTimers();
  }, [clearSimTimers]);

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

  // Cinematic 4-stage ~2.5s Simulate sequence wired to the real 3-domain solvers
  const handleRunJointSimulation = useCallback(() => {
    if (simStage !== 'idle' || !graph) return;
    clearSimTimers();
    const prevKm = routeDistanceKm;

    // Stage 1: Solar Ignition (0 - 0.4s)
    setSimNonce((n) => n + 1);
    setSimStage('ignition');

    // Stage 2: Shockwave & Energy Beams (0.4 - 1.1s) + run real solver pass
    timersRef.current.push(
      window.setTimeout(() => {
        setSimStage('shockwave');
        setBoomNonce((n) => n + 1);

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
        annealWorkerClient.step(15);
      }, 400)
    );

    // Stage 3: Hyperspeed Warp Orbit & Alignment (1.1 - 2.0s)
    timersRef.current.push(
      window.setTimeout(() => {
        setSimStage('warp');
      }, 1100)
    );

    // Stage 4: Smooth Settle & Result Reveal (2.0 - 2.55s)
    timersRef.current.push(
      window.setTimeout(() => {
        setSimStage('settle');
      }, 2000)
    );

    // Return cleanly to idle keeping delta badges visible
    timersRef.current.push(
      window.setTimeout(() => {
        setSimStage('idle');
      }, 2550)
    );
  }, [simStage, graph, clearSimTimers, routeDistanceKm, params]);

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
      onClick: () => enterPortal('admin', { domain: 'scheduling', section: 'scheduling' }),
    }),
    [dockConflicts, dockUtilPct, jointSolveMs, enterPortal]
  );

  const isSimulating = simStage !== 'idle';
  const warpActive = simStage === 'ignition' || simStage === 'shockwave' || simStage === 'warp';

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden flex flex-col text-[var(--ink-primary)] select-none bg-[#020512]">
      {/* Deep-Space 3-Layer Parallax Starfield + Nebulae + Shooting Stars + Warp Burst */}
      <QuantumNetwork3DBackground warpActive={warpActive} boomNonce={boomNonce} />

      {/* Minimal Top Floating Glass Bar (high z-50 so notification bell dropdown is always on top) */}
      <header className="relative z-50 px-4 sm:px-6 pt-3 shrink-0">
        <div className="max-w-6xl mx-auto h-[50px] rounded-2xl border border-[#38BDF8]/25 bg-[#04081A]/70 backdrop-blur-md px-3 sm:px-4 flex items-center justify-between gap-2 shadow-[0_12px_32px_rgba(0,0,0,0.5)]">
          {/* Left: Back (optional) + NEXUS Emblem */}
          <div className="flex items-center gap-2 min-w-0">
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
            <div className="h-7 w-7 rounded-lg border border-[#FDE68A]/50 bg-gradient-to-br from-[#F59E0B] via-[#EA580C] to-[#7C2D12] flex items-center justify-center shadow-[0_0_16px_rgba(251,191,36,0.45)] shrink-0">
              <Cpu className="h-3.5 w-3.5 text-[#FFFBEB]" />
            </div>
            <span className="font-display font-bold text-[15px] tracking-[0.06em] text-white">
              NEXUS
            </span>
          </div>

          {/* Center: Tiny Status Pill */}
          <div className="hidden lg:inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/28 bg-[#020512]/70 px-3 py-1 font-mono text-[10px] font-semibold text-[#BAE6FD]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00E58F] shadow-[0_0_8px_#00E58F]" />
            <span>Visakhapatnam AP · Quantum-Inspired Sim</span>
          </div>

          {/* Right: Simulate Button + Orbit/Pause + Working Notification Bell */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRunJointSimulation}
              disabled={isSimulating || !graph}
              className="inline-flex items-center gap-1.5 h-8 rounded-lg bg-gradient-to-r from-[#F59E0B] via-[#1E6BFF] to-[#7C3AED] hover:brightness-110 px-2.5 sm:px-3 font-mono text-[10.5px] font-bold text-white shadow-[0_0_18px_rgba(251,191,36,0.35)] transition-all cursor-pointer disabled:opacity-70"
            >
              <Sparkles className={cn('h-3.5 w-3.5', isSimulating && 'animate-spin')} />
              <span>{isSimulating ? 'Simulating...' : 'Simulate'}</span>
            </button>

            <button
              type="button"
              onClick={() => setOrbiting((v) => !v)}
              aria-label={orbiting ? 'Pause Orbit' : 'Resume Orbit'}
              className={cn(
                'inline-flex items-center gap-1 h-8 rounded-lg border px-2 font-mono text-[10.5px] font-semibold transition-colors cursor-pointer',
                orbiting
                  ? 'border-[#00D8FF]/45 bg-[#00D8FF]/12 text-[#67E8F9] hover:bg-[#00D8FF]/20'
                  : 'border-[#334155] bg-[#0B1434]/80 text-[#94A3B8] hover:text-white'
              )}
            >
              {orbiting ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{orbiting ? 'Orbit' : 'Pause'}</span>
            </button>

            <HeaderStatusCluster compact />
          </div>
        </div>
      </header>

      {/* Main 3D Solar System Stage */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-2 flex flex-col justify-between gap-2">
        {/* One Short Line Above the Solar System */}
        <div className="text-center pt-1">
          <h1 className="font-display font-medium text-[15px] sm:text-[19px] tracking-[-0.01em] text-[#E2E8F0]">
            Routes, hubs &amp; docks —{' '}
            <span className="bg-gradient-to-r from-[#FDE68A] via-[#67E8F9] to-[#A78BFA] bg-clip-text text-transparent font-semibold">
              orbiting one engine.
            </span>
          </h1>
        </div>

        {/* True 3D Sun-and-Planets Orbital Stage */}
        <div className="flex-1 flex flex-col justify-center">
          <SolarOrbitalStage
            routesData={routesData}
            hubsData={hubsData}
            docksData={docksData}
            orbiting={orbiting}
            simStage={simStage}
            simNonce={simNonce}
            solveMs={jointSolveMs}
            onSimulate={handleRunJointSimulation}
          />
        </div>

        {/* Bottom Slim Status Strip + 3 Minimal Role Portal Pills */}
        <div className="space-y-2.5 pb-2">
          {/* Slim Translucent Status Strip (Single Glance, Clickable) */}
          <div className="max-w-2xl mx-auto rounded-xl border border-[#38BDF8]/22 bg-[#04081A]/65 backdrop-blur-md px-2 py-1 grid grid-cols-2 sm:grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() => {
                setEmployeeTab('assigned-trucks');
                enterPortal('employee');
              }}
              className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <Truck className="h-3.5 w-3.5 text-[#00D8FF] shrink-0" />
              <span className="font-mono text-[9.5px] text-[#94A3B8]">Trucks</span>
              <span className="font-tabular text-[11px] font-bold text-white">
                {activeTruckCount}/{totalTruckCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAdminTab('incidents');
                enterPortal('admin');
              }}
              className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <AlertTriangle
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  alertsTotal === 0 ? 'text-[#00E58F]' : 'text-[#FF8C1A]'
                )}
              />
              <span className="font-mono text-[9.5px] text-[#94A3B8]">Alerts</span>
              <span
                className={cn(
                  'font-tabular text-[11px] font-bold',
                  alertsTotal === 0 ? 'text-[#00E58F]' : 'text-[#FF8C1A]'
                )}
              >
                {alertsTotal}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                enterPortal('admin', { domain: 'warehouse', section: 'warehouse' })
              }
              className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <WarehouseIcon className="h-3.5 w-3.5 text-[#A78BFA] shrink-0" />
              <span className="font-mono text-[9.5px] text-[#94A3B8]">Hubs</span>
              <span className="font-tabular text-[11px] font-bold text-[#DDD6FE]">
                {openHubs}/{totalHubs}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                enterPortal('admin', { domain: 'scheduling', section: 'scheduling' })
              }
              className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 hover:bg-white/5 transition-colors cursor-pointer"
            >
              <DockDoorIcon
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  dockConflicts === 0 ? 'text-[#00E58F]' : 'text-[#FCA5A5] animate-pulse'
                )}
              />
              <span className="font-mono text-[9.5px] text-[#94A3B8]">Docks</span>
              <span
                className={cn(
                  'font-tabular text-[11px] font-bold',
                  dockConflicts === 0 ? 'text-[#00E58F]' : 'text-[#FCA5A5]'
                )}
              >
                {dockConflicts}
              </span>
            </button>
          </div>

          {/* 3 Minimal Frosted-Glass Role Portal Pills */}
          <div className="max-w-3xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-2">
            {ROLE_PILLS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => enterPortal(item.role)}
                  className={cn(
                    'nexus-role-pill-3d group rounded-2xl border bg-[#04081A]/68 backdrop-blur-md px-3.5 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer text-left shadow-[0_14px_28px_-14px_rgba(0,0,0,0.85)]',
                    item.borderClass
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={cn(
                        'h-8 w-8 rounded-xl bg-gradient-to-br flex items-center justify-center shrink-0 border border-white/20',
                        item.iconBg
                      )}
                      style={{ boxShadow: `0 0 16px -4px ${item.accentHex}` }}
                    >
                      <Icon className="h-4 w-4 text-white" />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <div className="font-display text-[13.5px] font-bold text-white truncate">
                        {item.title}
                      </div>
                      <div className="font-mono text-[9.5px] text-[#94A3B8] truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[#64748B] group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
