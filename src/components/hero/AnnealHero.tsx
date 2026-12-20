import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Cpu,
  Navigation,
  Play,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { QuantumNetwork3DBackground } from '@/components/hero/QuantumNetwork3DBackground';
import { HeaderStatusCluster } from '@/components/layout/HeaderStatusCluster';
import { RoutePathIcon } from '@/components/icons/LogisticsIcons';
import { RoutingSqaSolver } from '@/engine/solvers/routingSqa';
import { SchedulingBifurcationSolver } from '@/engine/solvers/schedulingBifurcation';
import { WarehouseSqaSolver } from '@/engine/solvers/warehouseSqa';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore, type PortalRole } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

const ROLE_PORTALS: Array<{
  role: PortalRole;
  badge: string;
  title: string;
  subtitle: string;
  cta: string;
  accentHex: string;
  borderClass: string;
  pillClass: string;
  buttonClass: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    role: 'admin',
    badge: '01 · CONTROL TOWER',
    title: 'Admin Portal',
    subtitle: 'Route, Hub & Dock optimizers, disruption tests & CSV pipeline.',
    cta: 'Open Admin',
    accentHex: '#1E6BFF',
    borderClass: 'hover:border-[#1E6BFF]/75',
    pillClass: 'border-[#1E6BFF]/45 bg-[#1E6BFF]/15 text-[#60A5FA]',
    buttonClass:
      'bg-gradient-to-r from-[#1E6BFF] to-[#7C3AED] hover:from-[#1557D6] hover:to-[#6D28D9] text-white',
    icon: ShieldCheck,
  },
  {
    role: 'employee',
    badge: '02 · DISPATCH OPS',
    title: 'Employee Portal',
    subtitle: 'Live truck GPS beacons, 6+ shipment rows, capacity rings & AI assistant.',
    cta: 'Open Employee',
    accentHex: '#00D8FF',
    borderClass: 'hover:border-[#00D8FF]/75',
    pillClass: 'border-[#00D8FF]/45 bg-[#00D8FF]/12 text-[#00D8FF]',
    buttonClass:
      'bg-gradient-to-r from-[#0284C7] to-[#00C878] hover:from-[#0369A1] hover:to-[#059669] text-white',
    icon: UserCheck,
  },
  {
    role: 'driver',
    badge: '03 · CAB MANIFEST',
    title: 'Driver Portal',
    subtitle: 'Numbered delivery stops, live GPS sharing & one-tap drop status.',
    cta: 'Open Driver',
    accentHex: '#FF8C1A',
    borderClass: 'hover:border-[#FF8C1A]/75',
    pillClass: 'border-[#FF8C1A]/45 bg-[#FF8C1A]/15 text-[#FF8C1A]',
    buttonClass:
      'bg-gradient-to-r from-[#FF8C1A] to-[#1E6BFF] hover:from-[#EA580C] hover:to-[#1D4ED8] text-white',
    icon: Navigation,
  },
];

export function AnnealHero() {
  const {
    enterPortal,
    navHistory,
    goBack,
    fleet,
    scenario,
    params,
    lastRoutingSummary,
    lastSchedulingSummary,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  const [jointSolving, setJointSolving] = useState(false);
  const [jointSolveMs, setJointSolveMs] = useState<number | null>(null);
  const [jointMetrics, setJointMetrics] = useState<{
    routeKm: number;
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

  const handleRunJointSimulation = () => {
    if (jointSolving || !graph) return;
    setJointSolving(true);

    window.setTimeout(() => {
      const t0 = performance.now();

      // 1. Route Optimization pass (SQA)
      const routeSolver = new RoutingSqaSolver(graph, params.trotterSlices);
      let rRes = routeSolver.step(0, params.gamma, params.temperature);
      for (let i = 1; i <= 20; i += 1) {
        rRes = routeSolver.step(i / 20, params.gamma, params.temperature);
      }

      // 2. Warehouse Allocation pass (SQA)
      const hubSolver = new WarehouseSqaSolver(graph, params.trotterSlices);
      let hRes = hubSolver.step(0, params.gamma, params.temperature);
      for (let i = 1; i <= 20; i += 1) {
        hRes = hubSolver.step(i / 20, params.gamma, params.temperature);
      }

      // 3. Supply Chain Scheduling pass (Simulated Bifurcation)
      const schedSolver = new SchedulingBifurcationSolver(graph);
      let sRes = schedSolver.step(0, params.gamma, params.temperature, 20);
      for (let i = 1; i <= 20; i += 1) {
        sRes = schedSolver.step(i / 20, params.gamma, params.temperature, 20);
      }

      const elapsedMs = Math.max(1, Math.round(performance.now() - t0));

      setJointMetrics({
        routeKm: rRes.solution.totalDistanceKm,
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
  };

  return (
    <div className="nexus-midnight-bg relative min-h-[100dvh] w-full overflow-x-hidden flex flex-col text-[var(--ink-primary)] select-none">
      {/* Lightweight Moving 3D Background (CSS 3D Grid Floor + Flowing Canvas Nodes) */}
      <QuantumNetwork3DBackground />

      {/* Top Glass Header Bar */}
      <header className="nexus-glass-panel relative z-20 h-[56px] px-4 sm:px-7 border-b flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {navHistory.length > 0 && (
            <button
              type="button"
              onClick={goBack}
              className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[#00D8FF]/45 bg-[#1E6BFF]/15 px-2.5 font-mono text-[11px] font-semibold text-[#00D8FF] shadow-[0_0_12px_rgba(0,216,255,0.25)] hover:bg-[#1E6BFF]/25 transition-all cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
          )}

          {/* Neon Cyan/Blue NEXUS Emblem */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg border border-[#00D8FF]/45 bg-gradient-to-br from-[#0B2C7A] to-[#1E6BFF]/60 flex items-center justify-center shadow-[0_0_16px_rgba(0,216,255,0.35)] shrink-0">
              <Cpu className="h-4 w-4 text-[#00D8FF]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-[16px] tracking-[-0.03em] text-[var(--ink-primary)]">
                  NEXUS
                </span>
                <span className="hidden md:inline-flex items-center rounded-full border border-[#00D8FF]/35 bg-[#00D8FF]/10 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#00D8FF]">
                  VIZAG-AP CORRIDOR
                </span>
              </div>
              <div className="hidden sm:block font-mono text-[10px] text-[var(--ink-secondary)] truncate">
                {scenario.region} · Simulated Telemetry
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <HeaderStatusCluster />
          <button
            type="button"
            onClick={() => enterPortal('admin', { domain: 'routing', section: 'routing' })}
            className="hidden sm:inline-flex items-center gap-1.5 h-8 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] px-3 font-mono text-[11px] font-semibold text-white shadow-[0_4px_14px_rgba(30,107,255,0.45)] transition-colors cursor-pointer"
          >
            <RoutePathIcon className="h-3.5 w-3.5 text-white" />
            <span>01 Route Planner</span>
          </button>
        </div>
      </header>

      {/* Main 3D Home Content */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-5 flex flex-col justify-center gap-5">
        {/* Hero Block */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="text-center max-w-3xl mx-auto space-y-2.5"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-[#00D8FF]/40 bg-[#0B1434]/80 px-3.5 py-1 font-mono text-[10px] font-semibold tracking-[0.08em] text-[#00D8FF] shadow-[0_0_20px_rgba(0,216,255,0.2)]">
            <span className="h-2 w-2 rounded-full bg-[#00E58F] shadow-[0_0_8px_#00E58F]" />
            <span>QUANTUM-INSPIRED SIMULATION TOOL</span>
          </div>

          <h1 className="font-display font-bold text-3xl sm:text-5xl tracking-[-0.03em] leading-tight">
            <span className="text-[var(--ink-primary)]">Welcome to </span>
            <span className="bg-gradient-to-r from-[#60A5FA] via-[#00D8FF] to-[#38BDF8] bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(0,216,255,0.35)]">
              NEXUS
            </span>
          </h1>

          <p className="text-[14px] sm:text-[16px] font-medium text-[var(--ink-secondary)]">
            One Quantum-Inspired Engine. Routes, Hubs &amp; Docks Solved at Once.
          </p>
        </motion.div>

        {/* Main 3D Solver Trio (Route · Hub · Dock) Connected by Animated Glowing Energy Line */}
        <section className="relative space-y-4">
          {/* Animated Glowing Energy Line Connecting the 3 Cards */}
          <div
            aria-hidden="true"
            className="hidden lg:block pointer-events-none absolute top-1/2 left-[12%] right-[12%] h-[3px] -translate-y-1/2 rounded-full nexus-energy-connector opacity-75 blur-[0.5px]"
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 01 · Route Optimization */}
            <button
              type="button"
              onClick={() => enterPortal('admin', { domain: 'routing', section: 'routing' })}
              className={cn(
                'nexus-solver-trio-card nexus-glass-panel rounded-2xl border p-5 text-left flex flex-col justify-between gap-3.5 shadow-[0_20px_45px_-16px_rgba(30,107,255,0.45)] cursor-pointer group',
                jointSolveMs !== null
                  ? 'border-[#00D8FF]/75'
                  : 'border-[#1E6BFF]/40 hover:border-[#00D8FF]'
              )}
            >
              <div className="nexus-solver-depth-inner flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center rounded-full border border-[#1E6BFF]/45 bg-[#1E6BFF]/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#60A5FA]">
                    01 · ROUTE OPTIMIZATION
                  </span>
                  <h2 className="mt-2 font-display text-lg font-bold text-[var(--ink-primary)] group-hover:text-[#00D8FF] transition-colors">
                    Multi-Stop Fleet Solver
                  </h2>
                  <p className="mt-1 text-[11.5px] text-[var(--ink-secondary)] leading-snug">
                    Minimize Visakhapatnam/AP fleet distance &amp; fuel cost across multi-stop loops.
                  </p>
                </div>
                {/* Inline Isometric 3D Multi-Path Network SVG */}
                <svg width="64" height="54" viewBox="0 0 64 54" className="shrink-0" aria-hidden="true">
                  <polygon points="32,6 58,20 32,34 6,20" fill="rgba(30,107,255,0.16)" stroke="#38BDF8" strokeWidth="1.2" />
                  <path d="M16 22 Q32 10 48 22" fill="none" stroke="#00D8FF" strokeWidth="2" strokeLinecap="round" />
                  <path d="M16 22 Q32 32 48 22" fill="none" stroke="#1E6BFF" strokeWidth="1.8" strokeDasharray="3 2" />
                  <circle cx="16" cy="22" r="3.5" fill="#00E58F" />
                  <circle cx="32" cy="14" r="3" fill="#00D8FF" />
                  <circle cx="48" cy="22" r="3.5" fill="#60A5FA" />
                </svg>
              </div>

              <div className="nexus-solver-depth-inner flex items-center justify-between pt-2.5 border-t border-[var(--border-hairline)] font-tabular">
                <div>
                  <div className="font-mono text-[9.5px] uppercase text-[var(--ink-muted)]">
                    Total Fleet Distance
                  </div>
                  <div className="text-lg font-bold text-[#00D8FF]">
                    {routeDistanceKm.toFixed(1)} km{' '}
                    <span className="text-[11px] font-mono text-[var(--ink-secondary)]">
                      · {jointMetrics?.activeTrucks ?? activeTruckCount} trucks
                      {routeSavedPct > 0.1 ? ` · −${routeSavedPct.toFixed(1)}%` : ''}
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#60A5FA] group-hover:translate-x-0.5 transition-transform">
                  <span>Open</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>

            {/* 02 · Warehouse Allocation */}
            <button
              type="button"
              onClick={() => enterPortal('admin', { domain: 'warehouse', section: 'warehouse' })}
              className={cn(
                'nexus-solver-trio-card nexus-glass-panel rounded-2xl border p-5 text-left flex flex-col justify-between gap-3.5 shadow-[0_20px_45px_-16px_rgba(124,58,237,0.45)] cursor-pointer group',
                jointSolveMs !== null
                  ? 'border-[#C4B5FD]/75'
                  : 'border-[#7C3AED]/45 hover:border-[#00D8FF]'
              )}
            >
              <div className="nexus-solver-depth-inner flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center rounded-full border border-[#7C3AED]/45 bg-[#7C3AED]/18 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#C4B5FD]">
                    02 · WAREHOUSE ALLOCATION
                  </span>
                  <h2 className="mt-2 font-display text-lg font-bold text-[var(--ink-primary)] group-hover:text-[#00D8FF] transition-colors">
                    3D Hub Load Lattice
                  </h2>
                  <p className="mt-1 text-[11.5px] text-[var(--ink-secondary)] leading-snug">
                    Balance regional hub utilization, storage capacities &amp; outage recovery.
                  </p>
                </div>
                {/* Inline Isometric 3D Stacked Hub Cubes SVG */}
                <svg width="64" height="54" viewBox="0 0 64 54" className="shrink-0" aria-hidden="true">
                  <polygon points="24,10 38,18 24,26 10,18" fill="#7C3AED" fillOpacity="0.55" stroke="#C4B5FD" strokeWidth="1" />
                  <polygon points="10,18 24,26 24,42 10,34" fill="#4C1D95" fillOpacity="0.85" stroke="#A78BFA" strokeWidth="1" />
                  <polygon points="24,26 38,18 38,34 24,42" fill="#5B21B6" fillOpacity="0.85" stroke="#A78BFA" strokeWidth="1" />
                  <polygon points="44,18 56,25 44,32 32,25" fill="#00D8FF" fillOpacity="0.55" stroke="#BAE6FD" strokeWidth="1" />
                  <polygon points="32,25 44,32 44,46 32,39" fill="#0369A1" fillOpacity="0.85" stroke="#38BDF8" strokeWidth="1" />
                  <polygon points="44,32 56,25 56,39 44,46" fill="#0284C7" fillOpacity="0.85" stroke="#38BDF8" strokeWidth="1" />
                </svg>
              </div>

              <div className="nexus-solver-depth-inner flex items-center justify-between pt-2.5 border-t border-[var(--border-hairline)] font-tabular">
                <div>
                  <div className="font-mono text-[9.5px] uppercase text-[var(--ink-muted)]">
                    Active Hubs &amp; Peak Load
                  </div>
                  <div className="text-lg font-bold text-[#C4B5FD]">
                    {openHubs}/{totalHubs} Open{' '}
                    <span className="text-[11px] font-mono text-[#00D8FF]">
                      · {peakHubPct.toFixed(1)}% peak
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#C4B5FD] group-hover:translate-x-0.5 transition-transform">
                  <span>Open</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>

            {/* 03 · Supply Chain Scheduling */}
            <button
              type="button"
              onClick={() => enterPortal('admin', { domain: 'scheduling', section: 'scheduling' })}
              className={cn(
                'nexus-solver-trio-card nexus-glass-panel rounded-2xl border p-5 text-left flex flex-col justify-between gap-3.5 shadow-[0_20px_45px_-16px_rgba(0,229,143,0.38)] cursor-pointer group',
                jointSolveMs !== null
                  ? 'border-[#00E58F]/75'
                  : 'border-[#00E58F]/40 hover:border-[#00D8FF]'
              )}
            >
              <div className="nexus-solver-depth-inner flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center rounded-full border border-[#00E58F]/45 bg-[#00E58F]/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#00E58F]">
                    03 · SUPPLY CHAIN SCHEDULING
                  </span>
                  <h2 className="mt-2 font-display text-lg font-bold text-[var(--ink-primary)] group-hover:text-[#00D8FF] transition-colors">
                    3D Dock Wave Lanes
                  </h2>
                  <p className="mt-1 text-[11.5px] text-[var(--ink-secondary)] leading-snug">
                    Assign conflict-free loading dock bays and 24h dispatch wave time slots.
                  </p>
                </div>
                {/* Inline Isometric 3D Dock Bay Timeline SVG */}
                <svg width="64" height="54" viewBox="0 0 64 54" className="shrink-0" aria-hidden="true">
                  <rect x="6" y="10" width="52" height="9" rx="3" fill="rgba(11,20,52,0.9)" stroke="#38BDF8" strokeOpacity="0.45" />
                  <rect x="10" y="12" width="18" height="5" rx="2" fill="#00E58F" />
                  <rect x="32" y="12" width="20" height="5" rx="2" fill="#1E6BFF" />
                  <rect x="6" y="23" width="52" height="9" rx="3" fill="rgba(11,20,52,0.9)" stroke="#38BDF8" strokeOpacity="0.45" />
                  <rect x="16" y="25" width="22" height="5" rx="2" fill="#FF8C1A" />
                  <rect x="6" y="36" width="52" height="9" rx="3" fill="rgba(11,20,52,0.9)" stroke="#38BDF8" strokeOpacity="0.45" />
                  <rect x="10" y="38" width="14" height="5" rx="2" fill="#00D8FF" />
                  <rect x="28" y="38" width="24" height="5" rx="2" fill="#00E58F" />
                </svg>
              </div>

              <div className="nexus-solver-depth-inner flex items-center justify-between pt-2.5 border-t border-[var(--border-hairline)] font-tabular">
                <div>
                  <div className="font-mono text-[9.5px] uppercase text-[var(--ink-muted)]">
                    Dock Clashes &amp; Utilization
                  </div>
                  <div className="text-lg font-bold text-[#00E58F]">
                    {dockConflicts} Clashes{' '}
                    <span className="text-[11px] font-mono text-[#FF8C1A]">
                      · {dockUtilPct.toFixed(1)}% util
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#00E58F] group-hover:translate-x-0.5 transition-transform">
                  <span>Open</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>
          </div>

          {/* Joint Solver Action Row */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleRunJointSimulation}
              disabled={jointSolving || !graph}
              className="inline-flex items-center gap-2.5 h-11 rounded-xl bg-gradient-to-r from-[#1E6BFF] via-[#0284C7] to-[#00C878] hover:from-[#1557D6] hover:to-[#059669] px-5 font-mono text-[12px] font-bold tracking-[0.03em] text-white shadow-[0_10px_28px_-6px_rgba(0,216,255,0.55)] transition-all hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
            >
              {jointSolving ? (
                <>
                  <Sparkles className="h-4 w-4 animate-spin" />
                  <span>Solving Route · Hub · Dock...</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>Run Joint Quantum-Inspired Simulation</span>
                </>
              )}
            </button>

            <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[#0B1434]/85 px-3 py-2 font-mono text-[10.5px] text-[var(--ink-secondary)]">
              <span className="text-[#00D8FF] font-semibold">Quantum-Inspired Simulation</span>
              <span className="text-[var(--ink-muted)]">·</span>
              <span className="font-tabular font-bold text-[var(--ink-primary)]">
                {jointSolveMs !== null ? `Solved in ${jointSolveMs} ms` : 'Ready'}
              </span>
            </div>
          </div>
        </section>

        {/* 3 Role Portals Below */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              OPEN ROLE PORTAL
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {ROLE_PORTALS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.role}
                  className={cn(
                    'nexus-solver-trio-card nexus-glass-card-3d rounded-2xl border p-4 flex flex-col justify-between gap-3',
                    card.borderClass
                  )}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="space-y-1 min-w-0">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold',
                          card.pillClass
                        )}
                      >
                        {card.badge}
                      </span>
                      <h3 className="font-display text-[16px] font-bold text-[var(--ink-primary)]">
                        {card.title}
                      </h3>
                      <p className="text-[11.5px] text-[var(--ink-secondary)] leading-snug">
                        {card.subtitle}
                      </p>
                    </div>
                    <div
                      className="h-9 w-9 rounded-xl border border-white/15 bg-white/5 flex items-center justify-center shrink-0"
                      style={{ boxShadow: `0 0 16px -4px ${card.accentHex}` }}
                    >
                      <Icon className="h-4 w-4 text-[var(--ink-primary)]" />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => enterPortal(card.role)}
                    className={cn(
                      'w-full h-9 rounded-xl font-mono text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                      card.buttonClass
                    )}
                  >
                    <span>{card.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
