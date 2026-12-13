import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Fuel, LayoutDashboard } from 'lucide-react';
import { motion } from 'framer-motion';
import BlurText from '@/components/BlurText';
import DotGrid from '@/components/DotGrid';
import SpotlightCard from '@/components/SpotlightCard';
import SwitchButton from '@/components/kokonutui/switch-button';
import {
  DisruptionIcon,
  DockDoorIcon,
  ParcelIcon,
  RoutePathIcon,
  TruckIcon,
} from '@/components/icons/LogisticsIcons';
import {
  RoutingSqaSolver,
  solveRoutingClassical,
} from '@/engine/solvers/routingSqa';
import { SchedulingBifurcationSolver } from '@/engine/solvers/schedulingBifurcation';
import { annealWorkerClient } from '@/engine/workerClient';
import { useTheme } from '@/hooks/useTheme';
import {
  useSimulationStore,
  type EmployeeSection,
} from '@/store/useSimulationStore';
import type { OptimizationDomain, WorkerSnapshot } from '@/types/simulation';
import { formatINR } from '@/utils/currency';
import { cn } from '@/lib/utils';

type HeroCardId = OptimizationDomain | 'dashboard';

const MODULE_CARDS: {
  id: HeroCardId;
  code: string;
  title: string;
  description: string;
  accentVar: string;
  spotlightColor: string;
  target: { domain?: OptimizationDomain; section: EmployeeSection };
}[] = [
  {
    id: 'routing',
    code: '01',
    title: 'ROUTE PLANNER',
    description:
      'Multi-truck route optimization, fuel cost (₹) tracking, and live road disruption rerouting.',
    accentVar: 'var(--accent-quantum)',
    spotlightColor: '#3984F6',
    target: { domain: 'routing', section: 'routing' },
  },
  {
    id: 'warehouse',
    code: '02',
    title: 'WAREHOUSE NETWORK',
    description:
      'Regional hub load balancing, capacity rings, and warehouse outage recovery.',
    accentVar: 'var(--accent-warehouse)',
    spotlightColor: '#22B8A5',
    target: { domain: 'warehouse', section: 'warehouse' },
  },
  {
    id: 'scheduling',
    code: '03',
    title: 'DOCK SCHEDULE',
    description:
      'Conflict-free loading bay timelines and delivery wave coordination.',
    accentVar: 'var(--accent-bifurcation)',
    spotlightColor: '#A78BFA',
    target: { domain: 'scheduling', section: 'scheduling' },
  },
  {
    id: 'dashboard',
    code: '04',
    title: 'EMPLOYEE DASHBOARD',
    description:
      'Daily shipment CRUD, fleet availability controls, and CSV dataset import/export.',
    accentVar: 'var(--accent-ground)',
    spotlightColor: '#36B37E',
    target: { section: 'overview' },
  },
];

function MiniSchematic({ id }: { id: HeroCardId }) {
  if (id === 'routing') {
    return (
      <svg viewBox="0 0 180 50" className="w-full h-11" aria-hidden="true">
        <path
          d="M90,25 L34,12 L24,36 L58,44 L90,25 M90,25 L138,10 L156,31 L124,44 L90,25"
          fill="none"
          stroke="var(--accent-quantum)"
          strokeWidth="1.5"
          strokeOpacity="0.88"
        />
        <path
          d="M90,25 L50,9 L68,42 L28,22 L90,25"
          fill="none"
          stroke="var(--accent-classical)"
          strokeWidth="1"
          strokeDasharray="3 3"
          strokeOpacity="0.6"
        />
        {[
          [34, 12],
          [24, 36],
          [58, 44],
          [138, 10],
          [156, 31],
          [124, 44],
        ].map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r="2.4"
            fill="var(--bg-surface)"
            stroke="var(--ink-primary)"
            strokeWidth="1.2"
          />
        ))}
        <path
          d="M84,30 L84,22 L90,18 L96,22 L96,30 Z"
          fill="var(--bg-surface)"
          stroke="var(--accent-warehouse)"
          strokeWidth="1.4"
        />
        <rect x="116" y="11" width="9" height="6" rx="1.5" fill="var(--accent-ground)" />
      </svg>
    );
  }

  if (id === 'warehouse') {
    return (
      <svg viewBox="0 0 180 50" className="w-full h-11" aria-hidden="true">
        {[
          { cx: 46, cy: 23, color: 'var(--accent-warehouse)' },
          { cx: 92, cy: 32, color: 'var(--accent-quantum)' },
          { cx: 138, cy: 20, color: 'var(--accent-warehouse)' },
        ].map((hub, idx) => (
          <g key={idx}>
            <line
              x1={hub.cx}
              y1={hub.cy}
              x2={hub.cx - 18}
              y2={hub.cy + 11}
              stroke={hub.color}
              strokeOpacity="0.4"
              strokeWidth="1"
            />
            <line
              x1={hub.cx}
              y1={hub.cy}
              x2={hub.cx + 18}
              y2={hub.cy + 9}
              stroke={hub.color}
              strokeOpacity="0.4"
              strokeWidth="1"
            />
            <circle
              cx={hub.cx}
              cy={hub.cy}
              r="11"
              fill="none"
              stroke={hub.color}
              strokeOpacity="0.35"
              strokeWidth="1.4"
            />
            <path
              d={`M${hub.cx - 6},${hub.cy + 4} L${hub.cx - 6},${hub.cy - 2} L${hub.cx},${hub.cy - 6} L${hub.cx + 6},${hub.cy - 2} L${hub.cx + 6},${hub.cy + 4} Z`}
              fill="var(--bg-surface)"
              stroke={hub.color}
              strokeWidth="1.4"
            />
          </g>
        ))}
      </svg>
    );
  }

  if (id === 'scheduling') {
    return (
      <svg viewBox="0 0 180 50" className="w-full h-11" aria-hidden="true">
        {[10, 21, 32, 43].map((y, idx) => (
          <g key={y}>
            <line
              x1="16"
              y1={y}
              x2="164"
              y2={y}
              stroke="var(--border-hairline)"
              strokeWidth="1"
            />
            <rect
              x={22 + idx * 14}
              y={y - 4}
              width={36}
              height="8"
              rx="2"
              fill="var(--accent-bifurcation)"
              fillOpacity="0.22"
              stroke="var(--accent-bifurcation)"
              strokeWidth="1.2"
            />
            <rect
              x={82 + ((idx * 17) % 30)}
              y={y - 4}
              width={40}
              height="8"
              rx="2"
              fill="var(--accent-quantum)"
              fillOpacity="0.2"
              stroke="var(--accent-quantum)"
              strokeWidth="1.2"
            />
          </g>
        ))}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 180 50" className="w-full h-11" aria-hidden="true">
      <rect
        x="16"
        y="6"
        width="148"
        height="38"
        rx="4"
        fill="var(--bg-surface)"
        stroke="var(--border-hairline)"
        strokeWidth="1"
      />
      <rect x="22" y="11" width="38" height="7" rx="2" fill="var(--accent-ground)" fillOpacity="0.24" />
      <rect x="66" y="11" width="44" height="7" rx="2" fill="var(--accent-quantum)" fillOpacity="0.22" />
      <rect x="116" y="11" width="42" height="7" rx="2" fill="var(--accent-warehouse)" fillOpacity="0.22" />
      {[24, 31, 38].map((y, i) => (
        <g key={y}>
          <line x1="22" y1={y} x2="158" y2={y} stroke="var(--border-hairline)" strokeWidth="0.9" />
          <circle cx="26" cy={y - 2} r="1.5" fill={i === 1 ? 'var(--accent-warning)' : 'var(--accent-ground)'} />
        </g>
      ))}
    </svg>
  );
}

export function AnnealHero() {
  const { theme, isDark, setTheme } = useTheme();
  const {
    enterSimulator,
    fleet,
    fuelPricePerL,
    fuelEfficiencyKmPerL,
    lastRoutingSummary,
    lastSchedulingSummary,
    params,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const graph = snapshot?.graph ?? null;
  const nodes = graph?.nodes ?? [];
  const totalShipments = Math.max(0, nodes.length - 1);
  const totalDemand = useMemo(
    () => nodes.slice(1).reduce((s, n) => s + n.demand, 0),
    [nodes]
  );

  const activeVehicles = useMemo(
    () => fleet.filter((v) => v.status === 'active'),
    [fleet]
  );
  const totalActiveCap = useMemo(
    () => activeVehicles.reduce((s, v) => s + v.maxCapacity, 0),
    [activeVehicles]
  );
  const capacityShortfall = totalShipments > 0 && totalActiveCap < totalDemand;

  // Compute live routing savings (preferring latest worker routing snapshot, falling back cleanly on graph change)
  const routingSummary = useMemo(() => {
    if (
      snapshot?.classicalSolution.kind === 'routing' &&
      snapshot?.quantumSolution.kind === 'routing' &&
      snapshot.iteration > 0
    ) {
      return {
        classicalDistanceKm: snapshot.classicalSolution.totalDistanceKm,
        quantumDistanceKm: snapshot.quantumSolution.totalDistanceKm,
      };
    }
    if (lastRoutingSummary) {
      return {
        classicalDistanceKm: lastRoutingSummary.classicalDistanceKm,
        quantumDistanceKm: lastRoutingSummary.quantumDistanceKm,
      };
    }
    if (!graph || graph.nodes.length < 2) return null;
    const cl = solveRoutingClassical(graph);
    const sqa = new RoutingSqaSolver(graph, 4, cl.solution.routes);
    let qDist = cl.solution.totalDistanceKm;
    for (let i = 0; i < 16; i++) {
      const res = sqa.step(i, params.gamma, params.temperature);
      qDist = res.solution.totalDistanceKm;
    }
    return {
      classicalDistanceKm: cl.solution.totalDistanceKm,
      quantumDistanceKm: qDist,
    };
  }, [snapshot, lastRoutingSummary, graph, params.gamma, params.temperature]);

  // Compute live dock schedule health (preferring worker scheduling snapshot, falling back cleanly on graph change)
  const schedulingSummary = useMemo(() => {
    if (snapshot?.quantumSolution.kind === 'scheduling') {
      return {
        dockConflicts: snapshot.quantumSolution.dockConflicts,
        onTimeRatePct: snapshot.quantumSolution.onTimeRatePct,
        dockCount: graph?.docks.length ?? 0,
      };
    }
    if (lastSchedulingSummary) return lastSchedulingSummary;
    if (!graph || graph.docks.length === 0) return null;
    const schedSolver = new SchedulingBifurcationSolver(graph);
    let res = schedSolver.step(0, params.gamma, params.temperature);
    for (let i = 1; i <= 16; i++) {
      res = schedSolver.step(i, params.gamma, params.temperature);
    }
    return {
      dockConflicts: res.solution.dockConflicts,
      onTimeRatePct: res.solution.onTimeRatePct,
      dockCount: graph.docks.length,
    };
  }, [snapshot, lastSchedulingSummary, graph, params.gamma, params.temperature]);

  const eff = Math.max(0.5, fuelEfficiencyKmPerL);
  const classicalFuelInr = routingSummary
    ? (routingSummary.classicalDistanceKm / eff) * fuelPricePerL
    : 0;
  const quantumFuelInr = routingSummary
    ? (routingSummary.quantumDistanceKm / eff) * fuelPricePerL
    : 0;
  const fuelSavingsInr = Math.max(0, classicalFuelInr - quantumFuelInr);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden overflow-y-auto bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex flex-col">
      {/* Ambient Interactive DotGrid Background */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <DotGrid
          dotSize={3.2}
          gap={28}
          baseColor={isDark ? '#243247' : '#CFD6E0'}
          activeColor={isDark ? '#3984F6' : '#2563EB'}
          proximity={120}
          strength={0.18}
          glow={isDark ? 0.35 : 0.12}
          opacity={isDark ? 0.32 : 0.25}
          fade={0.35}
          mouseInteraction
          clickShock={false}
        />
      </div>

      {/* Subtle 3D Perspective Logistics Grid Backdrop */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-[52vh] z-0 overflow-hidden opacity-40"
        aria-hidden="true"
      >
        <div
          className="w-full h-full mx-auto max-w-6xl"
          style={{
            transform: 'perspective(900px) rotateX(58deg) translateY(16%)',
            transformOrigin: 'center bottom',
          }}
        >
          <svg viewBox="0 0 800 400" className="w-full h-full">
            <defs>
              <linearGradient id="meshFade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isDark ? '#3984F6' : '#2563EB'} stopOpacity="0.02" />
                <stop offset="55%" stopColor={isDark ? '#3984F6' : '#2563EB'} stopOpacity="0.2" />
                <stop offset="100%" stopColor={isDark ? '#36B37E' : '#16A34A'} stopOpacity="0.06" />
              </linearGradient>
            </defs>
            {Array.from({ length: 13 }).map((_, idx) => {
              const y = 30 + idx * 28;
              const dip1 = Math.sin((idx / 12) * Math.PI) * 32;
              const dip2 = Math.sin(((idx + 2) / 12) * Math.PI) * 50;
              return (
                <path
                  key={`h-${idx}`}
                  d={`M 20 ${y} Q 220 ${y - dip1}, 400 ${y + 8} T 780 ${y - dip2}`}
                  fill="none"
                  stroke="url(#meshFade)"
                  strokeWidth="1.2"
                />
              );
            })}
            {Array.from({ length: 15 }).map((_, idx) => {
              const x = 40 + idx * 52;
              return (
                <line
                  key={`v-${idx}`}
                  x1={x}
                  y1="20"
                  x2={x}
                  y2="380"
                  stroke={isDark ? 'rgba(57,132,246,0.12)' : 'rgba(37,99,235,0.10)'}
                  strokeWidth="1"
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* Top Navigation Bar */}
      <header className="relative z-10 h-[52px] px-4 sm:px-8 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/88 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <svg
            width="22"
            height="22"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="1.5"
              y="1.5"
              width="17"
              height="17"
              rx="3"
              stroke="var(--ink-primary)"
              strokeWidth="1.25"
            />
            <line x1="6.5" y1="1.5" x2="6.5" y2="18.5" stroke="var(--border-hairline)" strokeWidth="1" />
            <line x1="13.5" y1="1.5" x2="13.5" y2="18.5" stroke="var(--border-hairline)" strokeWidth="1" />
            <line x1="1.5" y1="6.5" x2="18.5" y2="6.5" stroke="var(--border-hairline)" strokeWidth="1" />
            <line x1="1.5" y1="13.5" x2="18.5" y2="13.5" stroke="var(--border-hairline)" strokeWidth="1" />
            <circle cx="6.5" cy="6.5" r="1.9" fill="var(--accent-quantum)" />
            <circle cx="13.5" cy="13.5" r="1.9" fill="var(--accent-ground)" />
            <line x1="6.5" y1="6.5" x2="13.5" y2="13.5" stroke="var(--ink-primary)" strokeWidth="1.25" />
          </svg>
          <span className="font-display font-bold text-[16px] tracking-[-0.03em]">
            NEXUS
          </span>
          <span className="hidden sm:inline-flex items-center rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
            LOGISTICS OPERATIONS SUITE
          </span>
        </div>

        <div className="flex items-center gap-2">
          <SwitchButton
            size="sm"
            showLabel
            reveal={false}
            theme={theme}
            onThemeChange={setTheme}
            className="border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] dark:border-[var(--border-hairline)] dark:bg-[var(--bg-surface)] dark:text-[var(--ink-primary)] dark:hover:bg-[var(--bg-recessed)] font-mono text-[11px]"
          />
          <button
            type="button"
            onClick={() => enterSimulator({ section: 'overview' })}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent-ground)] transition-colors cursor-pointer"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-[var(--accent-ground)]" />
            <span>EMPLOYEE DASHBOARD</span>
          </button>
          <button
            type="button"
            onClick={() => enterSimulator({ domain: 'routing', section: 'routing' })}
            className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--ink-muted)] transition-colors cursor-pointer"
          >
            <span>ROUTE PLANNER</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Centerpiece Hero Composition */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-4 sm:py-5 max-w-6xl w-full mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center text-center max-w-3xl"
        >
          {/* 1. Top Pill Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3.5 py-1 shadow-xs mb-3">
            <span className="inline-flex rounded-full h-2 w-2 bg-[var(--accent-ground)]" />
            <span className="font-mono text-[10px] sm:text-[11px] font-semibold tracking-[0.05em] text-[var(--ink-secondary)]">
              REAL-TIME FLEET, WAREHOUSE &amp; DOCK OPTIMIZATION
            </span>
          </div>

          {/* 2. Enterprise Dispatch Headline */}
          <h1 className="font-display font-bold text-[30px] sm:text-[42px] lg:text-[50px] leading-[1.06] tracking-[-0.03em] text-[var(--ink-primary)]">
            <BlurText
              text="Plan Faster Routes."
              delay={55}
              animateBy="words"
              direction="bottom"
              trigger="load"
              className="justify-center"
            />
            <BlurText
              text="Cut Fleet Fuel Costs."
              delay={65}
              animateBy="words"
              direction="bottom"
              trigger="load"
              className="justify-center text-[var(--accent-quantum)]"
            />
          </h1>

          {/* 3. Concise Subtitle */}
          <p className="mt-3 max-w-2xl text-[13.5px] sm:text-[15px] leading-relaxed text-[var(--ink-secondary)] font-normal">
            Optimize multi-stop delivery routes, balance regional warehouse capacity, and prevent loading dock bottlenecks in seconds.
          </p>

          {/* 4. Primary Action Buttons */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={() => enterSimulator({ domain: 'routing', section: 'routing' })}
              className="inline-flex h-10 items-center gap-2 px-5 rounded-[7px] bg-[#2563EB] hover:bg-[#1D4ED8] focus-visible:bg-[#1D4ED8] text-[#FFFFFF] hover:text-[#FFFFFF] font-mono text-[12px] font-semibold tracking-[0.04em] shadow-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              <RoutePathIcon className="h-4 w-4 text-[#FFFFFF]" />
              <span>OPEN ROUTE PLANNER</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={() => enterSimulator({ autoChaosDemo: true })}
              className="inline-flex h-10 items-center gap-2 rounded-[7px] border border-[var(--accent-classical)]/55 bg-[var(--bg-surface)] px-4 font-mono text-[12px] font-semibold tracking-[0.04em] text-[var(--accent-classical)] hover:bg-[var(--accent-classical)]/10 transition-colors cursor-pointer shadow-xs"
            >
              <DisruptionIcon className="h-4 w-4" />
              <span>SIMULATE ROAD DISRUPTION</span>
            </motion.button>
          </div>
        </motion.div>

        {/* Live Operational Snapshot Strip (Bound to Real State) */}
        <motion.section
          aria-label="Live Operational Snapshot"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08 }}
          className="mt-5 w-full grid grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3.5 py-2.5 shadow-xs">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.04em]">
                Active Shipments
              </span>
              <ParcelIcon className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
            </div>
            <div className="mt-1 font-tabular text-[17px] font-semibold text-[var(--ink-primary)] leading-tight">
              {graph ? `${totalShipments} stops` : '—'}
            </div>
            <div className="mt-0.5 font-tabular text-[10.5px] text-[var(--ink-muted)] truncate">
              {graph ? `${totalDemand.toLocaleString('en-IN')}u cargo load` : 'Loading corridor...'}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3.5 py-2.5 shadow-xs">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.04em]">
                Active Fleet
              </span>
              <TruckIcon
                className={cn(
                  'h-3.5 w-3.5',
                  capacityShortfall
                    ? 'text-[var(--accent-disruption)]'
                    : 'text-[var(--accent-ground)]'
                )}
              />
            </div>
            <div className="mt-1 font-tabular text-[17px] font-semibold text-[var(--ink-primary)] leading-tight">
              {activeVehicles.length}/{fleet.length} trucks
            </div>
            <div
              className={cn(
                'mt-0.5 font-tabular text-[10.5px] truncate',
                capacityShortfall ? 'text-[var(--accent-disruption)] font-medium' : 'text-[var(--ink-muted)]'
              )}
            >
              {totalActiveCap.toLocaleString('en-IN')}u fleet capacity
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3.5 py-2.5 shadow-xs">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.04em]">
                Projected Fuel Savings
              </span>
              <Fuel className="h-3.5 w-3.5 text-[var(--accent-ground)]" />
            </div>
            <div className="mt-1 font-tabular text-[17px] font-semibold text-[var(--accent-ground)] leading-tight">
              {routingSummary ? formatINR(fuelSavingsInr) : '—'}
            </div>
            <div className="mt-0.5 font-tabular text-[10.5px] text-[var(--ink-muted)] truncate">
              {routingSummary
                ? `${formatINR(quantumFuelInr)} vs ${formatINR(classicalFuelInr)} baseline`
                : 'Computing baseline...'}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3.5 py-2.5 shadow-xs">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.04em]">
                Dock Schedule Health
              </span>
              <DockDoorIcon className="h-3.5 w-3.5 text-[var(--accent-bifurcation)]" />
            </div>
            <div
              className={cn(
                'mt-1 font-tabular text-[17px] font-semibold leading-tight',
                schedulingSummary && schedulingSummary.dockConflicts > 0
                  ? 'text-[var(--accent-warning)]'
                  : 'text-[var(--accent-ground)]'
              )}
            >
              {schedulingSummary
                ? schedulingSummary.dockConflicts === 0
                  ? 'Conflict-Free'
                  : `${schedulingSummary.dockConflicts} Conflict${schedulingSummary.dockConflicts > 1 ? 's' : ''}`
                : '—'}
            </div>
            <div className="mt-0.5 font-tabular text-[10.5px] text-[var(--ink-muted)] truncate">
              {schedulingSummary
                ? `${schedulingSummary.dockCount} docks · ${schedulingSummary.onTimeRatePct.toFixed(0)}% on-time`
                : 'Scanning bays...'}
            </div>
          </div>
        </motion.section>

        {/* 4 Interactive 3D-Elevated Module Cards */}
        <div className="mt-4 w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {MODULE_CARDS.map((card, idx) => (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -4 }}
              transition={{
                duration: 0.32,
                delay: 0.1 + idx * 0.05,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="h-full"
            >
              <SpotlightCard
                theme={isDark ? 'dark' : 'light'}
                spotlightColor={card.spotlightColor}
                intensity={isDark ? 0.18 : 0.12}
                borderGlow={0.65}
                onClick={() => enterSimulator(card.target)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    enterSimulator(card.target);
                  }
                }}
                className="group h-full rounded-xl p-3.5 cursor-pointer border border-[var(--border-hairline)] [background-color:var(--bg-surface)] shadow-[0_12px_26px_-14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-quantum)] flex flex-col justify-between"
                style={{
                  '--spotlight-card-surface': 'var(--bg-surface)',
                  '--spotlight-card-border': 'var(--border-hairline)',
                } as React.CSSProperties}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="font-tabular text-[10.5px] font-semibold px-1.5 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] shrink-0"
                        style={{ color: card.accentVar }}
                      >
                        {card.code}
                      </span>
                      <span className="font-mono text-[10.5px] font-semibold tracking-[0.03em] text-[var(--ink-primary)] truncate">
                        {card.title}
                      </span>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>

                  <div className="my-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/75 p-2">
                    <MiniSchematic id={card.id} />
                  </div>
                </div>

                <p className="mt-2 text-[11.5px] leading-snug text-[var(--ink-secondary)]">
                  {card.description}
                </p>
              </SpotlightCard>
            </motion.div>
          ))}
        </div>
      </main>
    </div>
  );
}
