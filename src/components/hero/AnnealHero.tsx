import { ArrowRight, LayoutDashboard } from 'lucide-react';
import { motion } from 'framer-motion';
import BlurText from '@/components/BlurText';
import DotGrid from '@/components/DotGrid';
import SpotlightCard from '@/components/SpotlightCard';
import SwitchButton from '@/components/kokonutui/switch-button';
import {
  DisruptionIcon,
  RoutePathIcon,
} from '@/components/icons/LogisticsIcons';
import { useTheme } from '@/hooks/useTheme';
import {
  useSimulationStore,
  type EmployeeSection,
} from '@/store/useSimulationStore';
import type { OptimizationDomain } from '@/types/simulation';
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
      <svg viewBox="0 0 180 56" className="w-full h-13" aria-hidden="true">
        <path
          d="M90,28 L34,13 L24,39 L58,48 L90,28 M90,28 L138,11 L156,33 L124,48 L90,28"
          fill="none"
          stroke="var(--accent-quantum)"
          strokeWidth="1.6"
          strokeOpacity="0.9"
        />
        <path
          d="M90,28 L50,10 L68,45 L28,24 L90,28"
          fill="none"
          stroke="var(--accent-classical)"
          strokeWidth="1"
          strokeDasharray="3 3"
          strokeOpacity="0.6"
        />
        {[
          [34, 13],
          [24, 39],
          [58, 48],
          [138, 11],
          [156, 33],
          [124, 48],
        ].map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r="2.6"
            fill="var(--bg-surface)"
            stroke="var(--ink-primary)"
            strokeWidth="1.25"
          />
        ))}
        <path
          d="M84,33 L84,25 L90,20.5 L96,25 L96,33 Z"
          fill="var(--bg-surface)"
          stroke="var(--accent-warehouse)"
          strokeWidth="1.5"
        />
        <rect x="115" y="11" width="10" height="6.5" rx="1.5" fill="var(--accent-ground)" />
      </svg>
    );
  }

  if (id === 'warehouse') {
    return (
      <svg viewBox="0 0 180 56" className="w-full h-13" aria-hidden="true">
        {[
          { cx: 46, cy: 26, color: 'var(--accent-warehouse)' },
          { cx: 92, cy: 36, color: 'var(--accent-quantum)' },
          { cx: 138, cy: 23, color: 'var(--accent-warehouse)' },
        ].map((hub, idx) => (
          <g key={idx}>
            <line
              x1={hub.cx}
              y1={hub.cy}
              x2={hub.cx - 18}
              y2={hub.cy + 12}
              stroke={hub.color}
              strokeOpacity="0.45"
              strokeWidth="1.1"
            />
            <line
              x1={hub.cx}
              y1={hub.cy}
              x2={hub.cx + 18}
              y2={hub.cy + 10}
              stroke={hub.color}
              strokeOpacity="0.45"
              strokeWidth="1.1"
            />
            <circle
              cx={hub.cx}
              cy={hub.cy}
              r="11.5"
              fill="none"
              stroke={hub.color}
              strokeOpacity="0.38"
              strokeWidth="1.5"
            />
            <path
              d={`M${hub.cx - 6.5},${hub.cy + 4.5} L${hub.cx - 6.5},${hub.cy - 2} L${hub.cx},${hub.cy - 6.5} L${hub.cx + 6.5},${hub.cy - 2} L${hub.cx + 6.5},${hub.cy + 4.5} Z`}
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
      <svg viewBox="0 0 180 56" className="w-full h-13" aria-hidden="true">
        {[12, 24, 36, 48].map((y, idx) => (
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
              y={y - 4.5}
              width={36}
              height="9"
              rx="2"
              fill="var(--accent-bifurcation)"
              fillOpacity="0.22"
              stroke="var(--accent-bifurcation)"
              strokeWidth="1.2"
            />
            <rect
              x={82 + ((idx * 17) % 30)}
              y={y - 4.5}
              width={40}
              height="9"
              rx="2"
              fill="var(--accent-quantum)"
              fillOpacity="0.22"
              stroke="var(--accent-quantum)"
              strokeWidth="1.2"
            />
          </g>
        ))}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 180 56" className="w-full h-13" aria-hidden="true">
      <rect
        x="16"
        y="7"
        width="148"
        height="42"
        rx="4"
        fill="var(--bg-surface)"
        stroke="var(--border-hairline)"
        strokeWidth="1"
      />
      <rect x="22" y="13" width="38" height="7.5" rx="2" fill="var(--accent-ground)" fillOpacity="0.26" />
      <rect x="66" y="13" width="44" height="7.5" rx="2" fill="var(--accent-quantum)" fillOpacity="0.24" />
      <rect x="116" y="13" width="42" height="7.5" rx="2" fill="var(--accent-warehouse)" fillOpacity="0.24" />
      {[27, 35, 43].map((y, i) => (
        <g key={y}>
          <line x1="22" y1={y} x2="158" y2={y} stroke="var(--border-hairline)" strokeWidth="0.9" />
          <circle cx="26" cy={y - 2.2} r="1.6" fill={i === 1 ? 'var(--accent-warning)' : 'var(--accent-ground)'} />
        </g>
      ))}
    </svg>
  );
}

export function AnnealHero() {
  const { theme, isDark, setTheme } = useTheme();
  const enterSimulator = useSimulationStore((s) => s.enterSimulator);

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

      {/* Dimensional 3D Perspective Logistics Grid & Subtle Route-Node Glow Backdrop */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-[62vh] z-0 overflow-hidden opacity-50"
        aria-hidden="true"
      >
        <div
          className="w-full h-full mx-auto max-w-6xl"
          style={{
            transform: 'perspective(920px) rotateX(60deg) translateY(15%)',
            transformOrigin: 'center bottom',
          }}
        >
          <svg viewBox="0 0 800 400" className="w-full h-full">
            <defs>
              <linearGradient id="meshFade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isDark ? '#3984F6' : '#2563EB'} stopOpacity="0.02" />
                <stop offset="50%" stopColor={isDark ? '#3984F6' : '#2563EB'} stopOpacity="0.24" />
                <stop offset="100%" stopColor={isDark ? '#36B37E' : '#16A34A'} stopOpacity="0.08" />
              </linearGradient>
              <radialGradient id="routeNodeGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={isDark ? '#3984F6' : '#2563EB'} stopOpacity="0.45" />
                <stop offset="100%" stopColor={isDark ? '#3984F6' : '#2563EB'} stopOpacity="0" />
              </radialGradient>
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

            {/* Subtle Animated Route-Node Glows along 3D Grid */}
            {[
              { cx: 196, cy: 170, dur: '4.2s', color: isDark ? '#3984F6' : '#2563EB' },
              { cx: 404, cy: 226, dur: '5.1s', color: isDark ? '#22B8A5' : '#0D9488' },
              { cx: 612, cy: 184, dur: '4.7s', color: isDark ? '#36B37E' : '#16A34A' },
            ].map((node, idx) => (
              <g key={idx}>
                <circle cx={node.cx} cy={node.cy} r="28" fill="url(#routeNodeGlow)" opacity="0.55">
                  <animate
                    attributeName="r"
                    values="20;32;20"
                    dur={node.dur}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values="0.3;0.65;0.3"
                    dur={node.dur}
                    repeatCount="indefinite"
                  />
                </circle>
                <circle cx={node.cx} cy={node.cy} r="3.5" fill={node.color} opacity="0.85" />
              </g>
            ))}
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
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-6 max-w-6xl w-full mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center text-center max-w-3xl"
        >
          {/* 1. Top Pill Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3.5 py-1 shadow-xs mb-4">
            <span className="inline-flex rounded-full h-2 w-2 bg-[var(--accent-ground)]" />
            <span className="font-mono text-[10px] sm:text-[11px] font-semibold tracking-[0.05em] text-[var(--ink-secondary)]">
              REAL-TIME FLEET, WAREHOUSE &amp; DOCK OPTIMIZATION
            </span>
          </div>

          {/* 2. Enterprise Dispatch Headline */}
          <h1 className="font-display font-bold text-[34px] sm:text-[48px] lg:text-[56px] leading-[1.05] tracking-[-0.035em] text-[var(--ink-primary)]">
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
          <p className="mt-4 max-w-2xl text-[14px] sm:text-[16px] leading-relaxed text-[var(--ink-secondary)] font-normal">
            Optimize multi-stop delivery routes, balance regional warehouse capacity, and prevent loading dock bottlenecks in seconds.
          </p>

          {/* 4. Two Balanced CTA Buttons */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3.5">
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={() => enterSimulator({ domain: 'routing', section: 'routing' })}
              className="inline-flex h-10 items-center gap-2 px-5 rounded-[7px] bg-[#2563EB] hover:bg-[#1D4ED8] focus-visible:bg-[#1D4ED8] text-[#FFFFFF] hover:text-[#FFFFFF] font-mono text-[12px] font-semibold tracking-[0.04em] shadow-[0_6px_18px_-6px_rgba(37,99,235,0.65),inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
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

        {/* 4 Interactive 3D-Elevated Module Cards */}
        <div className="mt-9 w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {MODULE_CARDS.map((card, idx) => (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -4 }}
              transition={{
                duration: 0.34,
                delay: 0.1 + idx * 0.055,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="h-full"
            >
              <SpotlightCard
                theme={isDark ? 'dark' : 'light'}
                spotlightColor={card.spotlightColor}
                intensity={isDark ? 0.18 : 0.12}
                borderGlow={0.7}
                onClick={() => enterSimulator(card.target)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    enterSimulator(card.target);
                  }
                }}
                className={cn(
                  'group h-full rounded-xl p-4 cursor-pointer border border-[var(--border-hairline)] [background-color:var(--bg-surface)] flex flex-col justify-between transition-shadow duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-quantum)]',
                  isDark
                    ? 'shadow-[0_4px_12px_-4px_rgba(2,6,23,0.45),0_18px_36px_-16px_rgba(2,6,23,0.72),inset_0_1px_0_rgba(255,255,255,0.14)] hover:shadow-[0_8px_20px_-6px_rgba(2,6,23,0.55),0_24px_42px_-16px_rgba(2,6,23,0.85),inset_0_1px_0_rgba(255,255,255,0.2)]'
                    : 'shadow-[0_4px_12px_-4px_rgba(15,23,42,0.08),0_16px_32px_-16px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.95)] hover:shadow-[0_8px_20px_-6px_rgba(15,23,42,0.12),0_22px_38px_-14px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,1)]'
                )}
                style={{
                  '--spotlight-card-surface': 'var(--bg-surface)',
                  '--spotlight-card-border': 'var(--border-hairline)',
                } as React.CSSProperties}
              >
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="font-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                        style={{ color: card.accentVar }}
                      >
                        {card.code}
                      </span>
                      <span className="font-mono text-[11px] font-semibold tracking-[0.03em] text-[var(--ink-primary)] truncate">
                        {card.title}
                      </span>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>

                  <div className="my-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/80 p-2 shadow-[inset_0_1px_3px_rgba(0,0,0,0.16)]">
                    <MiniSchematic id={card.id} />
                  </div>
                </div>

                <p className="mt-2.5 text-[12px] leading-snug text-[var(--ink-secondary)]">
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
