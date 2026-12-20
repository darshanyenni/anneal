import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Box,
  CheckSquare,
  Cpu,
  Database,
  FileSpreadsheet,
  MapPin,
  Navigation,
  Package,
  Play,
  Route,
  ShieldCheck,
  Sparkles,
  Truck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { EnterpriseCommandBackground } from '@/components/hero/EnterpriseCommandBackground';
import { buildEnterpriseHubNetwork } from '@/components/hub3d/hubNetworkData';
import { HeaderStatusCluster } from '@/components/layout/HeaderStatusCluster';
import { RoutingSqaSolver } from '@/engine/solvers/routingSqa';
import { SchedulingBifurcationSolver } from '@/engine/solvers/schedulingBifurcation';
import { WarehouseSqaSolver } from '@/engine/solvers/warehouseSqa';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore, type PortalRole } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  accentTopClass: string;
  onClick?: () => void;
}

function RolePortalTiltCard({
  children,
  className,
  accentTopClass,
}: TiltCardProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 4.5, ry: px * 4.5 });
  };

  return (
    <div
      onMouseMove={handleMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
      style={{
        transform: `perspective(1050px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
        transformStyle: 'preserve-3d',
      }}
      className={cn(
        'relative rounded-2xl border border-slate-400/16 bg-[#0B1528]/88 backdrop-blur-md overflow-hidden transition-all duration-200 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.72)] hover:border-slate-300/30 hover:shadow-[0_24px_48px_-14px_rgba(0,0,0,0.82)] flex flex-col',
        className
      )}
    >
      {/* Semantic Top Accent Bar */}
      <div className={cn('h-[3px] w-full shrink-0', accentTopClass)} />
      {children}
    </div>
  );
}

function AdminWireframePreview() {
  return (
    <div className="rounded-lg border border-slate-400/14 bg-[#060D1C]/90 p-2 grid grid-cols-12 gap-1.5 h-[56px]">
      <div className="col-span-3 space-y-1">
        <div className="h-2 rounded bg-blue-500/45 w-full" />
        <div className="h-1.5 rounded bg-slate-700/80 w-4/5" />
        <div className="h-1.5 rounded bg-slate-700/80 w-3/4" />
      </div>
      <div className="col-span-6 rounded border border-slate-700/60 bg-[#0B1528] p-1 flex items-end gap-1">
        <div className="flex-1 bg-blue-500/50 rounded-t h-[45%]" />
        <div className="flex-1 bg-violet-500/55 rounded-t h-[75%]" />
        <div className="flex-1 bg-sky-400/60 rounded-t h-[60%]" />
        <div className="flex-1 bg-emerald-500/55 rounded-t h-[88%]" />
      </div>
      <div className="col-span-3 space-y-1">
        <div className="h-2 rounded bg-emerald-500/40 w-full" />
        <div className="h-2 rounded bg-amber-500/40 w-full" />
        <div className="h-2 rounded bg-slate-700/70 w-full" />
      </div>
    </div>
  );
}

function EmployeeWireframePreview() {
  return (
    <div className="rounded-lg border border-slate-400/14 bg-[#060D1C]/90 p-2 grid grid-cols-12 gap-1.5 h-[56px]">
      <div className="col-span-7 rounded border border-slate-700/60 bg-[#0B1528] p-1.5 flex flex-col justify-between">
        <div className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <div className="h-1.5 rounded bg-sky-400/45 w-2/3" />
        </div>
        <div className="h-1.5 rounded bg-slate-700/80 w-full" />
        <div className="h-1.5 rounded bg-emerald-500/40 w-5/6" />
      </div>
      <div className="col-span-5 flex flex-col gap-1 justify-center">
        <div className="h-3 rounded border border-sky-400/35 bg-sky-500/15" />
        <div className="h-3 rounded border border-emerald-400/35 bg-emerald-500/15" />
      </div>
    </div>
  );
}

function DriverWireframePreview() {
  return (
    <div className="rounded-lg border border-slate-400/14 bg-[#060D1C]/90 p-2 flex items-center gap-2 h-[56px]">
      <div className="h-9 w-9 rounded-full border-2 border-amber-400/65 bg-amber-500/12 flex items-center justify-center shrink-0">
        <Navigation className="h-4 w-4 text-amber-300" />
      </div>
      <div className="flex-1 space-y-1.5">
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 text-[6px]" />
          <div className="h-1.5 rounded bg-slate-600 flex-1" />
        </div>
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <div className="h-1.5 rounded bg-amber-400/50 w-4/5" />
        </div>
      </div>
    </div>
  );
}

export function AnnealHero() {
  const {
    enterPortal,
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
  const [simulating, setSimulating] = useState(false);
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

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const graph = snapshot?.graph;
  const activeTruckCount = fleet.filter((v) => v.status === 'active').length;
  const pendingStops = Math.max(0, (graph?.nodes?.length ?? 36) - 1);
  const openAlerts =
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
    if (simulating || !graph) return;
    setSimulating(true);

    window.setTimeout(() => {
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
      setSimulating(false);
      annealWorkerClient.step(15);
    }, 35);
  }, [simulating, graph, params, avgHubUtilPct]);

  const roleCards: Array<{
    role: PortalRole;
    badge: string;
    title: string;
    subtitle: string;
    summary: string;
    accentTopClass: string;
    badgeClass: string;
    buttonClass: string;
    icon: React.FC<{ className?: string }>;
    preview: React.ReactNode;
    capabilities: Array<{ icon: React.FC<{ className?: string }>; text: string }>;
    liveChip: string;
  }> = [
    {
      role: 'admin',
      badge: '01 · STRATEGIC',
      title: 'Admin Portal',
      subtitle: 'Strategic Control Tower',
      summary: 'End-to-end fleet, hub, and schedule governance.',
      accentTopClass: 'bg-gradient-to-r from-[#3B82F6] to-[#8B5CF6]',
      badgeClass: 'border-blue-400/35 bg-blue-500/12 text-blue-300',
      buttonClass:
        'bg-[#1E6BFF] hover:bg-[#1557D6] text-white',
      icon: ShieldCheck,
      preview: <AdminWireframePreview />,
      capabilities: [
        {
          icon: Cpu,
          text: 'Classical vs. Quantum-Inspired solver controls & cost/SLA deltas',
        },
        {
          icon: Box,
          text: '3D Hub Lattice capacity balancing & network diagnostics',
        },
        {
          icon: CheckSquare,
          text: 'Dock bay clash detection & auto-resolution',
        },
        {
          icon: FileSpreadsheet,
          text: 'Escalated incident queue, employee summary & CSV data import',
        },
      ],
      liveChip: `${activeTruckCount} Active Trucks · ${openAlerts} Open Alerts`,
    },
    {
      role: 'employee',
      badge: '02 · OPERATIONS',
      title: 'Employee Portal',
      subtitle: 'Daily Shift Operations',
      summary: 'Real-time shipment monitoring, alerts, and rerouting.',
      accentTopClass: 'bg-gradient-to-r from-[#10B981] to-[#38BDF8]',
      badgeClass: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
      buttonClass:
        'bg-[#059669] hover:bg-[#047857] text-white',
      icon: UserCheck,
      preview: <EmployeeWireframePreview />,
      capabilities: [
        {
          icon: Package,
          text: 'High-density Deliveries & Shipments table with fast filters',
        },
        {
          icon: Navigation,
          text: 'Live truck tracking view (Simulated GPS, ETA, heading & capacity ring)',
        },
        {
          icon: Route,
          text: 'Quick shipment entry, instant search & backup route switching',
        },
        {
          icon: Bot,
          text: 'AI Assistant, Predictive Maintenance cues & Incident Reporting',
        },
      ],
      liveChip: `${pendingStops} Pending Stops · ${openHubs} Hubs Active`,
    },
    {
      role: 'driver',
      badge: '03 · FIELD APP',
      title: 'Driver Portal',
      subtitle: 'Field Route Execution',
      summary: 'Focused, mobile-friendly stop execution on the road.',
      accentTopClass: 'bg-gradient-to-r from-[#F59E0B] to-[#3B82F6]',
      badgeClass: 'border-amber-400/35 bg-amber-500/12 text-amber-300',
      buttonClass:
        'bg-[#D97706] hover:bg-[#B45309] text-white',
      icon: Truck,
      preview: <DriverWireframePreview />,
      capabilities: [
        {
          icon: Truck,
          text: 'Assigned truck summary with capacity fill ring & next stop',
        },
        {
          icon: MapPin,
          text: 'Numbered stop-by-stop checklist with remaining km & ETA',
        },
        {
          icon: Activity,
          text: 'One-tap Start Trip, Mark Delivered & GPS sharing toggle',
        },
        {
          icon: Wrench,
          text: 'Instant Delay / Breakdown reporting synced to Admin & Employee',
        },
      ],
      liveChip: 'Next Stop Preview · T1–T14 Selector',
    },
  ];

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden flex flex-col text-slate-100 bg-[#060D1C]">
      <EnterpriseCommandBackground />

      {/* 1. Slim Frosted Top Bar (z-50 so notification bell dropdown is always on top) */}
      <header className="relative z-50 border-b border-slate-400/16 bg-[#060D1C]/80 backdrop-blur-md shrink-0">
        <div className="max-w-7xl mx-auto h-[52px] px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Left: Back (optional) + NEXUS Emblem */}
          <div className="flex items-center gap-2.5 min-w-0">
            {navHistory.length > 0 && (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex items-center gap-1 h-7 rounded-lg border border-slate-400/25 bg-[#0B1528] px-2 font-mono text-[10.5px] font-semibold text-sky-300 hover:border-sky-400 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}
            <div className="h-7 w-7 rounded-lg border border-sky-400/40 bg-gradient-to-br from-[#0F2A5C] to-[#1E6BFF]/75 flex items-center justify-center shrink-0">
              <Cpu className="h-3.5 w-3.5 text-sky-200" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display font-bold text-[15px] tracking-[0.04em] text-slate-50">
                NEXUS
              </span>
              <span className="hidden sm:inline font-mono text-[10px] text-slate-400 truncate">
                Logistics Intelligence
              </span>
            </div>
          </div>

          {/* Center: Subtle Pill + Sample/Simulated Indicator */}
          <div className="hidden lg:inline-flex items-center gap-2 rounded-full border border-slate-400/16 bg-[#0B1528]/90 px-3 py-1 font-mono text-[10px]">
            <span className="text-slate-300">
              Visakhapatnam AP · Quantum-Inspired Sim
            </span>
            <span className="h-3 w-px bg-slate-600/70" />
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Database className="h-3 w-3" />
              Sample / Simulated Data
            </span>
          </div>

          {/* Right: Live Status Dot + Working Notification Bell */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-emerald-400/25 bg-emerald-500/10 px-2 py-1 font-mono text-[10px] text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Live Status
            </span>
            <HeaderStatusCluster compact />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* 2. Centered Concise Hero Header + 3D Core Engine Trio */}
        <section className="space-y-5">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-[#0B1528]/90 px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.07em] text-sky-300">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              <span>ENTERPRISE LOGISTICS SIMULATION</span>
            </div>

            <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.03em]">
              <span className="bg-gradient-to-r from-slate-50 via-sky-200 to-cyan-300 bg-clip-text text-transparent">
                NEXUS Command Centre
              </span>
            </h1>

            <p className="text-[13.5px] sm:text-[15px] text-slate-400">
              Unified quantum-inspired optimization across routes, hubs, and dock schedules.
            </p>
          </div>

          {/* 3D Core Engine Trio with subtle animated pulse line */}
          <div className="relative">
            <div
              aria-hidden="true"
              className="hidden md:block pointer-events-none absolute top-1/2 left-[14%] right-[14%] h-[2px] -translate-y-1/2 nexus-energy-connector opacity-55"
            />
            <div className="relative grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {/* 01 · Route Optimization */}
              <button
                type="button"
                onClick={() =>
                  enterPortal('admin', { domain: 'routing', section: 'routing' })
                }
                className="nexus-solver-trio-card rounded-xl border border-slate-400/18 hover:border-sky-400/60 bg-[#0B1528]/90 p-4 text-left flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="space-y-1 min-w-0">
                  <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.05em] text-sky-300">
                    01 · Route Optimization
                  </div>
                  <div className="font-display text-[15.5px] font-bold text-slate-50 group-hover:text-sky-200 transition-colors">
                    {routeDistanceKm.toFixed(1)} km
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {jointMetrics?.activeTrucks ?? activeTruckCount} active trucks
                  </div>
                </div>
                <svg width="56" height="46" viewBox="0 0 56 46" className="shrink-0" aria-hidden="true">
                  <polygon points="28,4 52,17 28,30 4,17" fill="rgba(59,130,246,0.14)" stroke="#38BDF8" strokeOpacity="0.65" strokeWidth="1" />
                  <path d="M13 18 Q28 7 43 18" fill="none" stroke="#38BDF8" strokeWidth="1.8" />
                  <circle cx="13" cy="18" r="2.8" fill="#10B981" />
                  <circle cx="43" cy="18" r="2.8" fill="#60A5FA" />
                </svg>
              </button>

              {/* 02 · Hub Lattice 3D */}
              <button
                type="button"
                onClick={() =>
                  enterPortal('admin', { domain: 'warehouse', section: 'warehouse' })
                }
                className="nexus-solver-trio-card rounded-xl border border-slate-400/18 hover:border-violet-400/60 bg-[#0B1528]/90 p-4 text-left flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="space-y-1 min-w-0">
                  <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.05em] text-violet-300">
                    02 · Hub Lattice 3D
                  </div>
                  <div className="font-display text-[15.5px] font-bold text-slate-50 group-hover:text-violet-200 transition-colors tabular-nums">
                    {openHubs}/{totalHubs} Open Hubs
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {avgHubUtilPct.toFixed(1)}% avg utilization
                  </div>
                </div>
                <svg width="56" height="46" viewBox="0 0 56 46" className="shrink-0" aria-hidden="true">
                  <polygon points="22,8 34,15 22,22 10,15" fill="rgba(139,92,246,0.45)" stroke="#C4B5FD" strokeWidth="0.9" />
                  <polygon points="10,15 22,22 22,36 10,29" fill="rgba(76,29,149,0.8)" stroke="#A78BFA" strokeWidth="0.8" />
                  <polygon points="22,22 34,15 34,29 22,36" fill="rgba(91,33,182,0.85)" stroke="#A78BFA" strokeWidth="0.8" />
                  <polygon points="38,16 48,22 38,28 28,22" fill="rgba(56,189,248,0.45)" stroke="#BAE6FD" strokeWidth="0.9" />
                  <polygon points="28,22 38,28 38,40 28,34" fill="rgba(14,116,144,0.8)" stroke="#38BDF8" strokeWidth="0.8" />
                </svg>
              </button>

              {/* 03 · Dock Schedule */}
              <button
                type="button"
                onClick={() =>
                  enterPortal('admin', { domain: 'scheduling', section: 'scheduling' })
                }
                className="nexus-solver-trio-card rounded-xl border border-slate-400/18 hover:border-emerald-400/60 bg-[#0B1528]/90 p-4 text-left flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="space-y-1 min-w-0">
                  <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.05em] text-emerald-300">
                    03 · Dock Schedule
                  </div>
                  <div className="font-display text-[15.5px] font-bold text-slate-50 group-hover:text-emerald-200 transition-colors tabular-nums">
                    {dockUtilPct.toFixed(1)}% Util
                  </div>
                  <div
                    className={cn(
                      'font-mono text-[10px] tabular-nums',
                      dockConflicts === 0 ? 'text-emerald-400' : 'text-red-400'
                    )}
                  >
                    {dockConflicts} dock conflict{dockConflicts === 1 ? '' : 's'}
                  </div>
                </div>
                <svg width="56" height="46" viewBox="0 0 56 46" className="shrink-0" aria-hidden="true">
                  <rect x="6" y="8" width="44" height="8" rx="2.5" fill="rgba(15,23,42,0.9)" stroke="#475569" strokeWidth="0.8" />
                  <rect x="9" y="10" width="16" height="4" rx="1.5" fill="#10B981" />
                  <rect x="28" y="10" width="18" height="4" rx="1.5" fill="#3B82F6" />
                  <rect x="6" y="20" width="44" height="8" rx="2.5" fill="rgba(15,23,42,0.9)" stroke="#475569" strokeWidth="0.8" />
                  <rect x="14" y="22" width="19" height="4" rx="1.5" fill="#F59E0B" />
                  <rect x="6" y="32" width="44" height="8" rx="2.5" fill="rgba(15,23,42,0.9)" stroke="#475569" strokeWidth="0.8" />
                  <rect x="9" y="34" width="12" height="4" rx="1.5" fill="#38BDF8" />
                  <rect x="24" y="34" width="22" height="4" rx="1.5" fill="#10B981" />
                </svg>
              </button>
            </div>
          </div>

          {/* Centered Run Joint Simulation Action */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleRunJointSimulation}
              disabled={simulating || !graph}
              className="inline-flex items-center gap-2 h-10 rounded-xl bg-[#1E6BFF] hover:bg-[#1557D6] px-5 font-mono text-[11.5px] font-semibold text-white shadow-[0_8px_22px_-8px_rgba(30,107,255,0.65)] transition-all hover:-translate-y-0.5 disabled:opacity-65 cursor-pointer"
            >
              {simulating ? (
                <>
                  <Sparkles className="h-4 w-4 animate-spin" />
                  <span>Running Unified Solve...</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Run Joint Simulation</span>
                </>
              )}
            </button>

            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/16 bg-[#0B1528]/85 px-3 py-2 font-mono text-[10.5px] text-slate-300 tabular-nums">
              <span className={cn('h-1.5 w-1.5 rounded-full', solveMs !== null ? 'bg-emerald-400' : 'bg-sky-400')} />
              <span>
                {solveMs !== null
                  ? `Solved in ${solveMs} ms`
                  : 'Quantum-Inspired Sim Ready'}
              </span>
            </span>
          </div>
        </section>

        {/* 3. Elaborated 3D Role Dashboard Showcase */}
        <section className="space-y-4">
          <div className="text-center sm:text-left flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-400/14 pb-2.5">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-50 tracking-[-0.02em]">
                Role-Based Operations Portals
              </h2>
              <p className="text-[12.5px] text-slate-400">
                Select a workspace to inspect tailored tools, telemetry, and workflows.
              </p>
            </div>
            {openAlerts > 0 && (
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/12 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                <AlertTriangle className="h-3 w-3" />
                {openAlerts} active alert{openAlerts === 1 ? '' : 's'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {roleCards.map((card) => {
              const Icon = card.icon;
              return (
                <RolePortalTiltCard
                  key={card.role}
                  accentTopClass={card.accentTopClass}
                >
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-3.5">
                      {/* Header Row with translateZ badge */}
                      <div
                        className="flex items-start justify-between gap-2"
                        style={{ transform: 'translateZ(14px)' }}
                      >
                        <div>
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.04em]',
                              card.badgeClass
                            )}
                          >
                            {card.badge}
                          </span>
                          <h3 className="mt-2 font-display text-[19px] font-bold text-slate-50 leading-tight">
                            {card.title}
                          </h3>
                          <div className="font-mono text-[10.5px] text-slate-400">
                            {card.subtitle}
                          </div>
                        </div>
                        <div className="h-9 w-9 rounded-xl border border-slate-400/20 bg-[#060D1C] flex items-center justify-center shrink-0">
                          <Icon className="h-4.5 w-4.5 text-slate-200" />
                        </div>
                      </div>

                      {/* Concise Role Summary */}
                      <p className="text-[12.5px] text-slate-300 leading-relaxed">
                        {card.summary}
                      </p>

                      {/* Mini Crisp Wireframe Preview */}
                      {card.preview}

                      {/* Structured Capability List */}
                      <ul className="space-y-2 pt-1 border-t border-slate-400/12">
                        {card.capabilities.map((cap) => {
                          const CIcon = cap.icon;
                          return (
                            <li
                              key={cap.text}
                              className="flex items-start gap-2 text-[11.5px] text-slate-300 leading-snug"
                            >
                              <CIcon className="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />
                              <span>{cap.text}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    {/* Footer Live Readout Chip + Open Portal Button */}
                    <div className="space-y-2.5 pt-2 border-t border-slate-400/12">
                      <div className="rounded-lg border border-slate-400/14 bg-[#060D1C]/80 px-2.5 py-1.5 font-mono text-[10px] font-medium text-slate-300 tabular-nums">
                        {card.liveChip}
                      </div>
                      <button
                        type="button"
                        onClick={() => enterPortal(card.role)}
                        className={cn(
                          'w-full h-9 rounded-xl font-mono text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                          card.buttonClass
                        )}
                      >
                        <span>Open Portal</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </RolePortalTiltCard>
              );
            })}
          </div>
        </section>
      </main>

      {/* 4. Transparent Single-Line Footer */}
      <footer className="relative z-10 border-t border-slate-400/12 bg-[#060D1C]/70 py-3 px-4 text-center font-mono text-[10px] text-slate-500">
        Quantum-Inspired Simulation · Simulated Telemetry &amp; Sample Data (Visakhapatnam / AP Corridor)
      </footer>
    </div>
  );
}
