import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Cpu,
  Navigation,
  Route,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import { motion } from 'framer-motion';
import DotGrid from '@/components/DotGrid';
import SpotlightCard from '@/components/SpotlightCard';
import { HeaderStatusCluster } from '@/components/layout/HeaderStatusCluster';
import {
  DockDoorIcon,
  RoutePathIcon,
  WarehouseIcon,
} from '@/components/icons/LogisticsIcons';
import { annealWorkerClient } from '@/engine/workerClient';
import { useTheme } from '@/hooks/useTheme';
import { useSimulationStore, type PortalRole } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

const PORTAL_CARDS: Array<{
  role: PortalRole;
  badge: string;
  title: string;
  subtitle: string;
  cta: string;
  glowColor: string;
  accentHex: string;
  borderClass: string;
  pillClass: string;
  buttonClass: string;
  icon: React.FC<{ className?: string }>;
  highlights: string[];
}> = [
  {
    role: 'admin',
    badge: '01 · FULL CONTROL TOWER',
    title: 'Admin Portal',
    subtitle: 'Full optimization suite, facility balancing, dock scheduling & CSV pipeline.',
    cta: 'Enter Admin Control Tower',
    glowColor: '#1E6BFF',
    accentHex: '#1E6BFF',
    borderClass: 'hover:border-[#1E6BFF]/70',
    pillClass: 'border-[#1E6BFF]/45 bg-[#1E6BFF]/15 text-[#60A5FA]',
    buttonClass:
      'bg-gradient-to-r from-[#1E6BFF] to-[#7C3AED] hover:from-[#1557D6] hover:to-[#6D28D9] text-white shadow-[0_8px_22px_-6px_rgba(30,107,255,0.65)]',
    icon: ShieldCheck,
    highlights: [
      '01 Route Planner (Classical | Split | Quantum)',
      '02 Warehouse Network & Outage Recovery',
      '03 Dock Schedule & CSV Dataset Upload',
    ],
  },
  {
    role: 'employee',
    badge: '02 · DISPATCH & TELEMETRY',
    title: 'Employee Portal',
    subtitle: 'Daily fleet coordination, live truck GPS beacons, capacity rings & AI assistant.',
    cta: 'Enter Employee Portal',
    glowColor: '#00D8FF',
    accentHex: '#00D8FF',
    borderClass: 'hover:border-[#00D8FF]/70',
    pillClass: 'border-[#00D8FF]/45 bg-[#00D8FF]/12 text-[#00D8FF]',
    buttonClass:
      'bg-gradient-to-r from-[#0284C7] to-[#00C878] hover:from-[#0369A1] hover:to-[#059669] text-white shadow-[0_8px_22px_-6px_rgba(0,216,255,0.55)]',
    icon: UserCheck,
    highlights: [
      'Assigned Trucks (T1–T14) & Live GPS Control',
      'Regional Hub Capacity Rings & SLA Health',
      'AI Architect Assistant & Incident Handling',
    ],
  },
  {
    role: 'driver',
    badge: '03 · CAB & TRIP EXECUTION',
    title: 'Driver Portal',
    subtitle: 'Turn-by-turn trip manifest, numbered stops, live GPS beacon & drop status updates.',
    cta: 'Enter Driver Portal',
    glowColor: '#FF8C1A',
    accentHex: '#FF8C1A',
    borderClass: 'hover:border-[#FF8C1A]/70',
    pillClass: 'border-[#FF8C1A]/45 bg-[#FF8C1A]/15 text-[#FF8C1A]',
    buttonClass:
      'bg-gradient-to-r from-[#FF8C1A] to-[#1E6BFF] hover:from-[#EA580C] hover:to-[#1D4ED8] text-white shadow-[0_8px_22px_-6px_rgba(255,140,26,0.55)]',
    icon: Navigation,
    highlights: [
      'Assigned Route Stops (#1, #2, #3...) & Time Windows',
      'Simulated GPS Telemetry Sharing Toggle',
      'One-Tap On Route / Loading / Delivered Updates',
    ],
  },
];

export function AnnealHero() {
  const {
    enterPortal,
    enterSimulator,
    navHistory,
    goBack,
    fleet,
    truckLocations,
    scenario,
    lastRoutingSummary,
    lastSchedulingSummary,
  } = useSimulationStore();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const nodes = snapshot?.graph?.nodes ?? [];
  const totalDeliveries = Math.max(35, nodes.length - 1);
  const activeTruckCount = fleet.filter((v) => v.status === 'active').length;
  const totalTruckCount = fleet.length;

  const locValues = Object.values(truckLocations);
  const onRouteCount = locValues.filter((t) => t.status === 'En Route').length;
  const loadingCount = locValues.filter((t) => t.status === 'Loading').length;
  const delayedCount = locValues.filter((t) => t.status === 'Delayed').length;

  const qDist =
    lastRoutingSummary?.quantumDistanceKm ??
    (snapshot?.quantumSolution.kind === 'routing'
      ? snapshot.quantumSolution.totalDistanceKm
      : 5434.0);
  const avgDistKm = activeTruckCount > 0 ? qDist / activeTruckCount : qDist;

  const onTimePct =
    lastSchedulingSummary?.onTimeRatePct ??
    (snapshot?.quantumSolution.kind === 'scheduling'
      ? snapshot.quantumSolution.onTimeRatePct
      : 100);

  return (
    <div className="nexus-midnight-bg relative min-h-[100dvh] w-full overflow-x-hidden flex flex-col text-[var(--ink-primary)] select-none">
      {/* Subtle Ambient Particle Field */}
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <DotGrid
          dotSize={2}
          gap={34}
          baseColor={isDark ? '#1E3A8A' : '#CBD5E1'}
          activeColor={isDark ? '#00D8FF' : '#2563EB'}
          proximity={110}
          opacity={isDark ? 0.28 : 0.24}
          fade={0.35}
          mouseInteraction
          clickShock={false}
        />
      </div>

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
                  VIZAG-AP HUB
                </span>
              </div>
              <div className="hidden sm:block font-mono text-[10px] text-[var(--ink-secondary)] truncate">
                Welcome back, Darshan! · {scenario.region}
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

      {/* Main 3-Role Dashboard Hub Content */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-5 flex flex-col justify-center gap-5">
        {/* Welcome Banner + Quick Actions */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-4"
        >
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#00D8FF]/35 bg-[#0B1434]/75 px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.05em] text-[#00D8FF]">
              <span className="h-2 w-2 rounded-full bg-[#00E58F] shadow-[0_0_8px_#00E58F]" />
              <span>UNIFIED 3-ROLE LOGISTICS CONTROL TOWER · QUANTUM-INSPIRED SOLVER</span>
            </div>
            <h1 className="font-display font-bold text-2xl sm:text-4xl tracking-[-0.03em] text-[var(--ink-primary)]">
              Welcome back, <span className="text-[#00D8FF]">Darshan!</span>{' '}
              <span className="text-[var(--ink-secondary)] font-semibold text-xl sm:text-2xl">
                Choose Your Operations Portal.
              </span>
            </h1>
            <p className="text-[13px] sm:text-[14px] text-[var(--ink-secondary)]">
              Coordinate multi-stop routes, Visakhapatnam &amp; AP regional hubs, 24h dock waves, and live truck GPS across Admin, Employee, and Driver views.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => enterSimulator({ autoChaosDemo: true })}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#FF8C1A]/55 bg-[#FF8C1A]/12 px-3.5 font-mono text-[11px] font-semibold text-[#FF8C1A] hover:bg-[#FF8C1A]/20 transition-colors cursor-pointer"
            >
              <span>Simulate Road Disruption</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>

        {/* Live 4-Card Gradient KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="nexus-kpi-trucks rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#BAE6FD]">
                Total Trucks
              </div>
              <div className="font-tabular text-2xl font-bold text-white mt-0.5">
                {activeTruckCount}/{totalTruckCount}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[9.5px]">
                <span className="text-[#00E58F]">On Route {onRouteCount}</span>
                <span className="text-[#C4B5FD]">Load {loadingCount}</span>
                <span className="text-[#FF8C1A]">Del {delayedCount}</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <Truck className="h-5 w-5 text-[#60A5FA]" />
            </div>
          </div>

          <div className="nexus-kpi-deliveries rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#DDD6FE]">
                Total Deliveries
              </div>
              <div className="font-tabular text-2xl font-bold text-white mt-0.5">
                {totalDeliveries} Stops
              </div>
              <div className="mt-1 font-mono text-[9.5px] text-[#E9D5FF]">
                Kaggle AP Dataset (KG-001..{String(totalDeliveries).padStart(3, '0')})
              </div>
            </div>
            <div className="h-10 w-10 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <WarehouseIcon className="h-5 w-5 text-[#C4B5FD]" />
            </div>
          </div>

          <div className="nexus-kpi-distance rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#BAE6FD]">
                Avg Distance / Truck
              </div>
              <div className="font-tabular text-2xl font-bold text-white mt-0.5">
                {avgDistKm.toFixed(1)} km
              </div>
              <div className="mt-1 font-mono text-[9.5px] text-[#00D8FF]">
                Total Optimized: {qDist.toFixed(0)} km
              </div>
            </div>
            <div className="h-10 w-10 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <Route className="h-5 w-5 text-[#00D8FF]" />
            </div>
          </div>

          <div className="nexus-kpi-ontime rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#A7F3D0]">
                On-Time Delivery
              </div>
              <div className="font-tabular text-2xl font-bold text-white mt-0.5">
                {onTimePct.toFixed(1)}%
              </div>
              <div className="mt-1 font-mono text-[9.5px] text-[#00E58F]">
                Dock Conflicts: {lastSchedulingSummary?.dockConflicts ?? 0}
              </div>
            </div>
            {/* Emerald Ring */}
            <svg width="42" height="42" viewBox="0 0 42 42" className="shrink-0" aria-hidden="true">
              <circle cx="21" cy="21" r="16" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="4" />
              <circle
                cx="21"
                cy="21"
                r="16"
                fill="none"
                stroke="#00E58F"
                strokeWidth="4"
                strokeDasharray={`${Math.max(8, Math.round((onTimePct / 100) * 100.5))} 100.5`}
                strokeLinecap="round"
                transform="rotate(-90 21 21)"
              />
            </svg>
          </div>
        </div>

        {/* 3 Large Elevated 3D Role Portal Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {PORTAL_CARDS.map((card, idx) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.role}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, delay: 0.06 + idx * 0.06 }}
                className="h-full"
              >
                <SpotlightCard
                  theme={isDark ? 'dark' : 'light'}
                  spotlightColor={card.glowColor}
                  intensity={isDark ? 0.22 : 0.12}
                  borderGlow={0.85}
                  className={cn(
                    'nexus-glass-card-3d h-full rounded-2xl p-5 flex flex-col justify-between gap-4 border',
                    card.borderClass
                  )}
                  style={{
                    '--spotlight-card-surface': 'var(--bg-surface)',
                    '--spotlight-card-border': 'var(--border-hairline)',
                  } as React.CSSProperties}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.04em]',
                          card.pillClass
                        )}
                      >
                        {card.badge}
                      </span>
                      <div
                        className="h-9 w-9 rounded-xl border border-white/15 bg-white/5 flex items-center justify-center shrink-0"
                        style={{ boxShadow: `0 0 18px -4px ${card.accentHex}` }}
                      >
                        <Icon className="h-4.5 w-4.5 text-[var(--ink-primary)]" />
                      </div>
                    </div>

                    <div>
                      <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                        {card.title}
                      </h2>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
                        {card.subtitle}
                      </p>
                    </div>

                    <ul className="space-y-1.5 pt-1 border-t border-[var(--border-hairline)]">
                      {card.highlights.map((h) => (
                        <li
                          key={h}
                          className="flex items-center gap-2 font-mono text-[11px] text-[var(--ink-secondary)]"
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: card.accentHex }}
                          />
                          <span className="truncate">{h}</span>
                        </li>
                      ))}
                    </ul>

                    {card.role === 'admin' && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => enterPortal('admin', { domain: 'routing', section: 'routing' })}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 py-1 font-mono text-[10px] text-[#60A5FA] hover:border-[#1E6BFF] cursor-pointer"
                        >
                          <RoutePathIcon className="h-3 w-3" />
                          01 Route
                        </button>
                        <button
                          type="button"
                          onClick={() => enterPortal('admin', { domain: 'warehouse', section: 'warehouse' })}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 py-1 font-mono text-[10px] text-[#00D8FF] hover:border-[#00D8FF] cursor-pointer"
                        >
                          <WarehouseIcon className="h-3 w-3" />
                          02 Hubs
                        </button>
                        <button
                          type="button"
                          onClick={() => enterPortal('admin', { domain: 'scheduling', section: 'scheduling' })}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 py-1 font-mono text-[10px] text-[#A78BFA] hover:border-[#7C3AED] cursor-pointer"
                        >
                          <DockDoorIcon className="h-3 w-3" />
                          03 Docks
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => enterPortal(card.role)}
                    className={cn(
                      'w-full h-10 rounded-xl font-mono text-[11.5px] font-semibold tracking-[0.03em] inline-flex items-center justify-center gap-2 transition-all cursor-pointer',
                      card.buttonClass
                    )}
                  >
                    <span>{card.cta}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </SpotlightCard>
              </motion.div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
