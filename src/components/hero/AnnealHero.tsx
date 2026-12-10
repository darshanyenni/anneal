import { ArrowRight, Flame, Play } from 'lucide-react';
import { motion } from 'framer-motion';
import BlurText from '@/components/BlurText';
import DotGrid from '@/components/DotGrid';
import SpotlightCard from '@/components/SpotlightCard';
import AttractButton from '@/components/kokonutui/attract-button';
import SwitchButton from '@/components/kokonutui/switch-button';
import { useTheme } from '@/hooks/useTheme';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { OptimizationDomain } from '@/types/simulation';

const DOMAIN_CARDS: {
  domain: OptimizationDomain;
  code: string;
  title: string;
  description: string;
  accentVar: string;
  spotlightColor: string;
}[] = [
  {
    domain: 'routing',
    code: '01',
    title: 'ROUTE FIELD',
    description:
      'Untangle 500-stop delivery routes using Trotter quantum tunneling.',
    accentVar: 'var(--accent-quantum)',
    spotlightColor: '#3B82F6',
  },
  {
    domain: 'warehouse',
    code: '02',
    title: 'HUB LATTICE',
    description:
      'Balance regional warehouse catchments & stop hub overloads.',
    accentVar: 'var(--accent-ground)',
    spotlightColor: '#10B981',
  },
  {
    domain: 'scheduling',
    code: '03',
    title: 'WAVE SCHEDULE',
    description:
      'Eliminate port dock deadlocks with Simulated Bifurcation.',
    accentVar: 'var(--accent-bifurcation)',
    spotlightColor: '#A78BFA',
  },
];

function MiniSchematic({ domain }: { domain: OptimizationDomain }) {
  if (domain === 'routing') {
    return (
      <svg viewBox="0 0 180 64" className="w-full h-14" aria-hidden="true">
        <path
          d="M90,32 L34,16 L24,44 L58,52 L90,32 M90,32 L138,14 L156,38 L124,54 L90,32"
          fill="none"
          stroke="var(--accent-quantum)"
          strokeWidth="1.5"
          strokeOpacity="0.85"
        />
        <path
          d="M90,32 L50,12 L68,50 L28,28 L90,32"
          fill="none"
          stroke="var(--accent-classical)"
          strokeWidth="1"
          strokeDasharray="3 3"
          strokeOpacity="0.55"
        />
        {[
          [34, 16],
          [24, 44],
          [58, 52],
          [138, 14],
          [156, 38],
          [124, 54],
        ].map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r="2.5"
            fill="var(--bg-surface)"
            stroke="var(--ink-primary)"
            strokeWidth="1.2"
          />
        ))}
        <rect
          x="85"
          y="27"
          width="10"
          height="10"
          fill="var(--bg-surface)"
          stroke="var(--accent-quantum)"
          strokeWidth="1.5"
        />
      </svg>
    );
  }

  if (domain === 'warehouse') {
    return (
      <svg viewBox="0 0 180 64" className="w-full h-14" aria-hidden="true">
        {[
          { cx: 48, cy: 26, r: 18 },
          { cx: 94, cy: 42, r: 17 },
          { cx: 136, cy: 24, r: 18 },
        ].map((hub, idx) => (
          <g key={idx}>
            <circle
              cx={hub.cx}
              cy={hub.cy}
              r={hub.r}
              fill="var(--accent-ground)"
              fillOpacity="0.08"
              stroke="var(--accent-ground)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <circle
              cx={hub.cx}
              cy={hub.cy}
              r="5"
              fill="var(--bg-surface)"
              stroke="var(--accent-ground)"
              strokeWidth="1.6"
            />
          </g>
        ))}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 180 64" className="w-full h-14" aria-hidden="true">
      {[14, 28, 42, 54].map((y, idx) => (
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
            y={y - 5}
            width={38}
            height="10"
            rx="2"
            fill="var(--accent-bifurcation)"
            fillOpacity="0.22"
            stroke="var(--accent-bifurcation)"
            strokeWidth="1.2"
          />
          <rect
            x={82 + ((idx * 17) % 30)}
            y={y - 5}
            width={42}
            height="10"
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

export function AnnealHero() {
  const { theme, isDark, setTheme } = useTheme();
  const enterSimulator = useSimulationStore((s) => s.enterSimulator);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden overflow-y-auto bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex flex-col">
      {/* Ambient Interactive WebGL DotGrid Background (@react-bits) */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <DotGrid
          dotSize={3.5}
          gap={26}
          baseColor={isDark ? '#252C3B' : '#CFCAC0'}
          activeColor={isDark ? '#3B82F6' : '#0047FF'}
          proximity={125}
          strength={0.22}
          glow={isDark ? 0.5 : 0.18}
          opacity={isDark ? 0.42 : 0.34}
          fade={0.35}
          mouseInteraction
          clickShock={false}
        />
      </div>

      {/* Minimal Top Hero Bar */}
      <header className="relative z-10 h-14 px-4 sm:px-8 border-b border-[var(--border-hairline)]/70 bg-[var(--bg-canvas)]/75 backdrop-blur-md flex items-center justify-between gap-3">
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
              rx="2"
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
            ANNEAL
          </span>
          <span className="hidden sm:inline-flex items-center rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
            Q-FIELD SIMULATOR
          </span>
        </div>

        <div className="flex items-center gap-2.5">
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
            onClick={() => enterSimulator()}
            className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]/80 px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--ink-muted)] transition-colors cursor-pointer"
          >
            <span>SKIP TO LAB</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Centerpiece Hero Composition */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-10 max-w-6xl w-full mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center text-center max-w-3xl"
        >
          {/* 1. Mono Eyebrow Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 px-3.5 py-1.5 shadow-xs backdrop-blur-sm mb-6">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent-ground)] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--accent-ground)]" />
            </span>
            <span className="font-mono text-[10px] sm:text-[11px] font-semibold tracking-[0.06em] text-[var(--ink-secondary)]">
              LIVE IN-BROWSER QUANTUM-INSPIRED SOLVER · UP TO 500 NODES
            </span>
          </div>

          {/* 2. Kinetic Headline (@react-bits BlurText) */}
          <h1 className="font-display font-bold text-[36px] sm:text-[54px] lg:text-[62px] leading-[1.06] tracking-[-0.035em] text-[var(--ink-primary)]">
            <BlurText
              text="Escape Local Minima."
              delay={75}
              animateBy="words"
              direction="bottom"
              trigger="load"
              className="justify-center"
            />
            <BlurText
              text="Optimize Logistics at Scale."
              delay={85}
              animateBy="words"
              direction="bottom"
              trigger="load"
              className="justify-center text-[var(--accent-quantum)]"
            />
          </h1>

          {/* 3. Concise 1-Sentence Subtitle */}
          <p className="mt-5 max-w-2xl text-[15px] sm:text-[17px] leading-relaxed text-[var(--ink-secondary)] font-normal">
            Pit real-time Simulated Quantum Annealing &amp; Simulated Bifurcation against classical dispatch heuristics—then drop live disruptions and watch the network tunnel to ground state.
          </p>

          {/* 4. Primary Action Cluster */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <AttractButton
              type="button"
              onClick={() => enterSimulator()}
              density={1.1}
              radius={48}
              className="h-11 px-6 rounded-[7px] bg-[var(--accent-quantum)] hover:opacity-95 text-white font-mono text-[12px] font-semibold tracking-[0.04em] shadow-sm dark:bg-[var(--accent-quantum)] dark:text-white dark:hover:opacity-95"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>LAUNCH SIMULATOR</span>
            </AttractButton>

            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={() => enterSimulator({ autoChaosDemo: true })}
              className="inline-flex h-11 items-center gap-2 rounded-[7px] border border-[var(--accent-classical)]/50 bg-[var(--bg-surface)]/90 px-5 font-mono text-[12px] font-semibold tracking-[0.04em] text-[var(--accent-classical)] hover:bg-[var(--accent-classical)]/10 transition-colors cursor-pointer shadow-xs"
            >
              <Flame className="h-4 w-4" />
              <span>WATCH LIVE CHAOS DEMO</span>
            </motion.button>
          </div>
        </motion.div>

        {/* Interactive 3-Domain Launchpad Cards (@react-bits SpotlightCard) */}
        <div className="mt-12 w-full grid grid-cols-1 md:grid-cols-3 gap-4">
          {DOMAIN_CARDS.map((card, idx) => (
            <motion.div
              key={card.domain}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.45,
                delay: 0.15 + idx * 0.08,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <SpotlightCard
                theme={isDark ? 'dark' : 'light'}
                spotlightColor={card.spotlightColor}
                intensity={isDark ? 0.22 : 0.16}
                borderGlow={0.75}
                onClick={() => enterSimulator({ domain: card.domain })}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    enterSimulator({ domain: card.domain });
                  }
                }}
                className="group h-full rounded-xl p-5 cursor-pointer border border-[var(--border-hairline)] [background-color:var(--bg-surface)] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-quantum)]"
                style={{
                  '--spotlight-card-surface': 'var(--bg-surface)',
                  '--spotlight-card-border': 'var(--border-hairline)',
                } as React.CSSProperties}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="font-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)]"
                      style={{ color: card.accentVar }}
                    >
                      {card.code}
                    </span>
                    <span className="font-mono text-[12px] font-semibold tracking-[0.04em] text-[var(--ink-primary)]">
                      {card.title}
                    </span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)] group-hover:translate-x-0.5 transition-all" />
                </div>

                <div className="my-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-2">
                  <MiniSchematic domain={card.domain} />
                </div>

                <p className="mt-3 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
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
