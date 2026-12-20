import { memo, useEffect, useRef, useState } from 'react';
import { Route, Sparkles } from 'lucide-react';
import { DockDoorIcon, WarehouseIcon } from '@/components/icons/LogisticsIcons';
import { cn } from '@/lib/utils';

export interface SolarPlanetData {
  id: 'routes' | 'hubs' | 'docks';
  title: string;
  chip: string;
  chipTone: 'cyan' | 'violet' | 'emerald' | 'amber' | 'red';
  deltaText: string;
  accentHex: string;
  glowRgba: string;
  orbBg: string;
  onClick: () => void;
}

interface SolarOrbitalStageProps {
  routesData: SolarPlanetData;
  hubsData: SolarPlanetData;
  docksData: SolarPlanetData;
  orbiting: boolean;
  viewAsCards: boolean;
  boomNonce: number;
  isSimulating: boolean;
  solveMs: number | null;
  onSimulate: () => void;
}

const ORBIT_SPECS = [
  // Evenly spaced 120° apart, co-rotating at equal angular speed so planets NEVER overlap or clip
  { id: 'routes' as const, rx: 288, ry: 96, tilt: -0.09, speed: 0.21, baseAngle: 2.55 },
  { id: 'hubs' as const, rx: 268, ry: 106, tilt: 0.12, speed: 0.21, baseAngle: -0.58 },
  { id: 'docks' as const, rx: 278, ry: 100, tilt: 0.03, speed: 0.21, baseAngle: 0.98 },
];

const CHIP_TONE_CLASSES: Record<SolarPlanetData['chipTone'], string> = {
  cyan: 'border-[#00D8FF]/50 bg-[#04081A]/90 text-[#00D8FF]',
  violet: 'border-[#A78BFA]/55 bg-[#04081A]/90 text-[#C4B5FD]',
  emerald: 'border-[#00E58F]/50 bg-[#04081A]/90 text-[#00E58F]',
  amber: 'border-[#FF8C1A]/55 bg-[#04081A]/90 text-[#FFB366]',
  red: 'border-[#EF4444]/65 bg-[#04081A]/92 text-[#FCA5A5] animate-pulse',
};

function PlanetIcon({ id }: { id: SolarPlanetData['id'] }) {
  if (id === 'routes') return <Route className="h-5 w-5 text-[#E0F2FE]" />;
  if (id === 'hubs') return <WarehouseIcon className="h-5 w-5 text-[#EDE9FE]" />;
  return <DockDoorIcon className="h-5 w-5 text-[#D1FAE5]" />;
}

export const SolarOrbitalStage = memo(function SolarOrbitalStage({
  routesData,
  hubsData,
  docksData,
  orbiting,
  viewAsCards,
  boomNonce,
  isSimulating,
  solveMs,
  onSimulate,
}: SolarOrbitalStageProps) {
  const planets = [routesData, hubsData, docksData];
  const stageRef = useRef<HTMLDivElement | null>(null);
  const planetRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const ambientLineRefs = useRef<Array<SVGLineElement | null>>([null, null, null]);
  const beamLineRefs = useRef<Array<SVGLineElement | null>>([null, null, null]);

  const hoverPausedRef = useRef(false);
  const orbitingRef = useRef(orbiting);
  orbitingRef.current = orbiting;

  const anglesRef = useRef<number[]>(ORBIT_SPECS.map((s) => s.baseAngle));
  const boostRef = useRef<number>(0);

  const [boomActive, setBoomActive] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Trigger BOOM shockwave + beam flash + momentary orbit speed-up
  useEffect(() => {
    if (boomNonce === 0) return;
    setBoomActive(true);
    setExpanded(true);
    boostRef.current = 1.0;

    const timer = window.setTimeout(() => {
      setBoomActive(false);
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [boomNonce]);

  // 60fps lightweight orbital loop updating DOM transforms & SVG line endpoints directly
  useEffect(() => {
    if (viewAsCards) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;
    let lastTs = performance.now();

    const layoutPlanets = (dtSec: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (w < 640) return; // Mobile uses clean arc layout

      const cx = w * 0.5;
      const cy = h * 0.5;
      const scaleFactor = Math.min(1.06, Math.max(0.72, w / 820));

      // Decay momentary BOOM orbit boost smoothly over ~1s
      if (boostRef.current > 0) {
        boostRef.current = Math.max(0, boostRef.current - dtSec * 0.95);
      }

      const canMove = !prefersReducedMotion && orbitingRef.current && !hoverPausedRef.current;
      const speedMul = 1 + boostRef.current * 4.2;

      ORBIT_SPECS.forEach((spec, idx) => {
        if (canMove) {
          anglesRef.current[idx] += spec.speed * dtSec * speedMul;
        }
        const theta = anglesRef.current[idx];
        const rx = spec.rx * scaleFactor;
        const ry = spec.ry * scaleFactor;

        const lx = rx * Math.cos(theta);
        const ly = ry * Math.sin(theta);

        // Apply orbital plane tilt
        const cosT = Math.cos(spec.tilt);
        const sinT = Math.sin(spec.tilt);
        const x = cx + lx * cosT - ly * sinT;
        const y = cy + lx * sinT + ly * cosT;

        // Depth scaling: sin(theta) > 0 means front half of ellipse
        const depth = Math.sin(theta);
        const pScale = 0.9 + depth * 0.13;
        const pOpacity = 0.84 + depth * 0.16;
        const pZ = depth >= 0 ? 30 : 10;

        const el = planetRefs.current[idx];
        if (el) {
          el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${pScale.toFixed(3)})`;
          el.style.opacity = pOpacity.toFixed(3);
          el.style.zIndex = String(pZ);
        }

        const amb = ambientLineRefs.current[idx];
        if (amb) {
          amb.setAttribute('x1', cx.toFixed(1));
          amb.setAttribute('y1', cy.toFixed(1));
          amb.setAttribute('x2', x.toFixed(1));
          amb.setAttribute('y2', y.toFixed(1));
        }

        const beam = beamLineRefs.current[idx];
        if (beam) {
          beam.setAttribute('x1', cx.toFixed(1));
          beam.setAttribute('y1', cy.toFixed(1));
          beam.setAttribute('x2', x.toFixed(1));
          beam.setAttribute('y2', y.toFixed(1));
        }
      });
    };

    const tick = (ts: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      layoutPlanets(dtSec);
      raf = requestAnimationFrame(tick);
    };

    layoutPlanets(0);
    if (!prefersReducedMotion) {
      raf = requestAnimationFrame(tick);
    }

    const onResize = () => layoutPlanets(0);
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [viewAsCards]);

  // Accessible static card grid fallback ("View as Cards")
  if (viewAsCards) {
    return (
      <div className="w-full max-w-4xl mx-auto space-y-4">
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onSimulate}
            disabled={isSimulating}
            className="inline-flex items-center gap-2.5 h-11 rounded-full border border-[#00D8FF]/55 bg-gradient-to-r from-[#0B2C7A] via-[#1E6BFF] to-[#7C3AED] px-6 font-mono text-[11.5px] font-bold tracking-[0.06em] text-white shadow-[0_0_28px_rgba(0,216,255,0.45)] hover:brightness-110 transition-all cursor-pointer disabled:opacity-65"
          >
            <Sparkles className={cn('h-4 w-4 text-[#00D8FF]', isSimulating && 'animate-spin')} />
            <span>
              {isSimulating
                ? 'SIMULATING...'
                : solveMs !== null
                  ? `SIMULATE AGAIN · ${solveMs} ms`
                  : 'NEXUS · TAP TO SIMULATE'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {planets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={p.onClick}
              className="nexus-role-pill-3d nexus-glass-panel rounded-2xl border p-4 text-left flex flex-col items-center gap-2.5 cursor-pointer"
              style={{
                borderColor: expanded ? `${p.accentHex}99` : `${p.accentHex}55`,
                boxShadow: expanded
                  ? `0 0 28px -8px ${p.glowRgba}`
                  : `0 16px 32px -18px ${p.glowRgba}`,
              }}
            >
              <div
                className="h-14 w-14 rounded-full flex items-center justify-center border border-white/25"
                style={{
                  background: p.orbBg,
                  boxShadow: `0 0 24px -4px ${p.glowRgba}`,
                }}
              >
                <PlanetIcon id={p.id} />
              </div>
              <div className="font-display text-[16px] font-bold text-[var(--ink-primary)]">
                {p.title}
              </div>
              <span
                className={cn(
                  'rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums',
                  CHIP_TONE_CLASSES[p.chipTone]
                )}
              >
                {p.chip}
              </span>
              {expanded && (
                <span className="rounded-full border border-[#00E58F]/40 bg-[#00E58F]/12 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#00E58F]">
                  {p.deltaText}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Render Core NEXUS Orb (shared between desktop stage & mobile arc)
  const renderCoreOrb = (compact = false) => (
    <div
      className={cn(
        'relative flex items-center justify-center',
        compact ? 'w-[152px] h-[152px]' : 'w-[192px] h-[192px]'
      )}
      style={{ perspective: '900px' }}
    >
      {/* 3 Counter-Rotating Tilted Neon Gyro Rings (pointer-events-none) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-14px] rounded-full border border-[#00D8FF]/55 nexus-gyro-ring-1"
        style={{ boxShadow: '0 0 18px rgba(0,216,255,0.28)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-24px] rounded-full border border-[#1E6BFF]/50 nexus-gyro-ring-2"
        style={{ boxShadow: '0 0 20px rgba(30,107,255,0.26)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-6px] rounded-full border border-[#7C3AED]/55 nexus-gyro-ring-3"
        style={{ boxShadow: '0 0 18px rgba(124,58,237,0.32)' }}
      />

      {/* BOOM Expanding Radial Shockwave Rings (Cyan -> Violet -> Emerald) */}
      {boomActive && (
        <div
          key={`boom-${boomNonce}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          <span
            className="absolute left-1/2 top-1/2 h-[140px] w-[140px] rounded-full border-2 border-[#00D8FF] nexus-shockwave-ring"
            style={{ boxShadow: '0 0 28px rgba(0,216,255,0.8)' }}
          />
          <span
            className="absolute left-1/2 top-1/2 h-[140px] w-[140px] rounded-full border-2 border-[#7C3AED] nexus-shockwave-ring"
            style={{
              animationDelay: '120ms',
              boxShadow: '0 0 28px rgba(124,58,237,0.8)',
            }}
          />
          <span
            className="absolute left-1/2 top-1/2 h-[140px] w-[140px] rounded-full border-2 border-[#00E58F] nexus-shockwave-ring"
            style={{
              animationDelay: '240ms',
              boxShadow: '0 0 28px rgba(0,229,143,0.8)',
            }}
          />
        </div>
      )}

      {/* Luminous Interactive Core Button */}
      <button
        type="button"
        onClick={onSimulate}
        disabled={isSimulating}
        aria-label="Run Joint Quantum-Inspired Simulation"
        className={cn(
          'relative z-20 rounded-full border border-[#00D8FF]/70 flex flex-col items-center justify-center text-center cursor-pointer transition-transform hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#00D8FF]',
          compact ? 'w-[126px] h-[126px]' : 'w-[144px] h-[144px]',
          boomActive ? 'nexus-orb-flare' : 'nexus-orb-breathe'
        )}
        style={{
          background:
            'radial-gradient(circle at 38% 32%, rgba(0,216,255,0.92) 0%, rgba(30,107,255,0.82) 32%, rgba(11,20,52,0.96) 72%, rgba(4,8,26,0.99) 100%)',
        }}
      >
        {/* Inner Rotating Wireframe SVG Meridian Sphere */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="pointer-events-none absolute inset-1 w-[calc(100%-8px)] h-[calc(100%-8px)] opacity-40 nexus-meridian-spin"
        >
          <circle cx="60" cy="60" r="54" fill="none" stroke="#BAE6FD" strokeWidth="0.9" />
          <ellipse cx="60" cy="60" rx="54" ry="22" fill="none" stroke="#00D8FF" strokeWidth="0.8" />
          <ellipse cx="60" cy="60" rx="22" ry="54" fill="none" stroke="#38BDF8" strokeWidth="0.8" />
          <ellipse
            cx="60"
            cy="60"
            rx="42"
            ry="54"
            fill="none"
            stroke="#A78BFA"
            strokeWidth="0.7"
            transform="rotate(35 60 60)"
          />
        </svg>

        <span className="relative z-10 font-display font-bold text-[19px] sm:text-[22px] tracking-[0.08em] text-white drop-shadow-[0_0_12px_rgba(0,216,255,0.8)]">
          NEXUS
        </span>
        <span className="relative z-10 mt-1 rounded-full bg-[#04081A]/65 border border-[#00D8FF]/45 px-2 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.08em] text-[#BAE6FD]">
          {isSimulating ? 'SOLVING...' : 'TAP TO SIMULATE'}
        </span>
      </button>
    </div>
  );

  // Render Orbiting Planet Node Button
  const renderPlanetNode = (p: SolarPlanetData, compact = false) => (
    <button
      type="button"
      onClick={p.onClick}
      onFocus={() => {
        hoverPausedRef.current = true;
      }}
      onBlur={() => {
        hoverPausedRef.current = false;
      }}
      className="group relative flex flex-col items-center gap-1.5 cursor-pointer focus:outline-none"
    >
      {/* Floating Post-BOOM Delta Badge */}
      {expanded && (
        <span className="pointer-events-none mb-0.5 whitespace-nowrap rounded-full border border-[#00E58F]/55 bg-[#04081A]/95 px-2 py-0.5 font-mono text-[9px] font-semibold text-[#00E58F] shadow-[0_0_14px_rgba(0,229,143,0.35)]">
          {p.deltaText}
        </span>
      )}

      {/* Glowing 3D Circular Planet Orb */}
      <div
        className={cn(
          'rounded-full border border-white/30 flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-focus-visible:ring-2 group-focus-visible:ring-[#00D8FF]',
          compact ? 'h-14 w-14' : 'h-[68px] w-[68px]'
        )}
        style={{
          background: p.orbBg,
          boxShadow: expanded
            ? `0 0 34px 2px ${p.glowRgba}, inset 0 2px 10px rgba(255,255,255,0.35)`
            : `0 0 22px -2px ${p.glowRgba}, inset 0 2px 8px rgba(255,255,255,0.28)`,
        }}
      >
        <PlanetIcon id={p.id} />
      </div>

      {/* Crisp Upright Label + Live Metric Chip */}
      <span className="font-display text-[13px] font-bold tracking-[-0.01em] text-[var(--ink-primary)] group-hover:text-[#00D8FF] transition-colors">
        {p.title}
      </span>
      <span
        className={cn(
          'whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold tabular-nums backdrop-blur-md shadow-lg',
          CHIP_TONE_CLASSES[p.chipTone]
        )}
      >
        {p.chip}
      </span>
    </button>
  );

  return (
    <div className="relative w-full">
      {/* Desktop & Tablet 3D Solar-System Orbital Stage (>= 768px) */}
      <div
        ref={stageRef}
        onMouseEnter={() => {
          hoverPausedRef.current = true;
        }}
        onMouseLeave={() => {
          hoverPausedRef.current = false;
        }}
        className="hidden md:block relative w-full max-w-[900px] h-[360px] mx-auto"
      >
        {/* Subtle Tilted Elliptical Orbital Guide Tracks (pointer-events-none) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 900 360"
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
        >
          <ellipse
            cx="450"
            cy="180"
            rx="288"
            ry="96"
            fill="none"
            stroke="rgba(30,107,255,0.22)"
            strokeWidth="1"
            strokeDasharray="4 6"
            transform="rotate(-5.2 450 180)"
          />
          <ellipse
            cx="450"
            cy="180"
            rx="268"
            ry="106"
            fill="none"
            stroke="rgba(124,58,237,0.22)"
            strokeWidth="1"
            strokeDasharray="4 6"
            transform="rotate(6.9 450 180)"
          />
          <ellipse
            cx="450"
            cy="180"
            rx="278"
            ry="100"
            fill="none"
            stroke="rgba(0,229,143,0.18)"
            strokeWidth="1"
            strokeDasharray="3 6"
            transform="rotate(1.7 450 180)"
          />
        </svg>

        {/* Live Dashed SVG Energy Links & BOOM Beam Flash (pixel-locked to moving planets) */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible z-[15]"
        >
          {planets.map((p, idx) => (
            <line
              key={`amb-${p.id}`}
              ref={(el) => {
                ambientLineRefs.current[idx] = el;
              }}
              stroke={p.accentHex}
              strokeOpacity="0.32"
              strokeWidth="1.25"
              strokeDasharray="4 5"
            />
          ))}
          {boomActive &&
            planets.map((p, idx) => (
              <line
                key={`beam-${boomNonce}-${p.id}`}
                ref={(el) => {
                  beamLineRefs.current[idx] = el;
                }}
                stroke={p.accentHex}
                strokeLinecap="round"
                className="nexus-beam-flash"
                style={{ filter: `drop-shadow(0 0 8px ${p.accentHex})` }}
              />
            ))}
        </svg>

        {/* Center NEXUS Orb */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
          {renderCoreOrb(false)}
        </div>

        {/* 3 Revolving Planets */}
        {planets.map((p, idx) => (
          <div
            key={p.id}
            ref={(el) => {
              planetRefs.current[idx] = el;
            }}
            className="absolute left-0 top-0 will-change-transform"
          >
            {renderPlanetNode(p, false)}
          </div>
        ))}
      </div>

      {/* Mobile Clean Arc Layout (< 768px) — zero clipping or overlap */}
      <div className="md:hidden flex flex-col items-center gap-6 py-2">
        {renderCoreOrb(true)}

        <div className="relative w-full max-w-[360px] grid grid-cols-3 gap-2 pt-1">
          {/* Subtle connecting arc */}
          <svg
            aria-hidden="true"
            viewBox="0 0 360 36"
            className="pointer-events-none absolute -top-5 left-0 w-full h-9 opacity-45"
          >
            <path
              d="M 55 32 Q 180 -6 305 32"
              fill="none"
              stroke="#00D8FF"
              strokeWidth="1.2"
              strokeDasharray="4 5"
            />
          </svg>

          {planets.map((p, idx) => (
            <div
              key={p.id}
              className={cn(
                'flex justify-center',
                idx === 1 && 'translate-y-2'
              )}
            >
              {renderPlanetNode(p, true)}
            </div>
          ))}
        </div>
      </div>

      {/* Compact Post-BOOM Timing Pill */}
      {solveMs !== null && (
        <div className="mt-1 flex justify-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#00E58F]/40 bg-[#04081A]/85 px-3 py-1 font-mono text-[10px] text-[#00E58F] backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00E58F]" />
            <span className="tabular-nums">Updated · {solveMs} ms</span>
            <span className="text-[var(--ink-muted)]">·</span>
            <span className="text-[var(--ink-secondary)]">Quantum-Inspired Sim</span>
          </div>
        </div>
      )}
    </div>
  );
});
