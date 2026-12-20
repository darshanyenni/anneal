import { memo, useEffect, useRef, useState } from 'react';
import { Route } from 'lucide-react';
import { DockDoorIcon, WarehouseIcon } from '@/components/icons/LogisticsIcons';
import { cn } from '@/lib/utils';

export type SolarSimStage = 'idle' | 'ignition' | 'shockwave' | 'warp' | 'settle';

export interface SolarPlanetData {
  id: 'routes' | 'hubs' | 'docks';
  title: string;
  chip: string;
  chipTone: 'cyan' | 'violet' | 'emerald' | 'amber' | 'red';
  deltaText: string;
  accentHex: string;
  onClick: () => void;
}

interface SolarOrbitalStageProps {
  routesData: SolarPlanetData;
  hubsData: SolarPlanetData;
  docksData: SolarPlanetData;
  orbiting: boolean;
  simStage: SolarSimStage;
  simNonce: number;
  solveMs: number | null;
  onSimulate: () => void;
}

interface OrbitSpec {
  id: 'routes' | 'hubs' | 'docks';
  rx: number;
  rz: number;
  tiltX: number;
  tiltZ: number;
  speed: number;
  baseAngle: number;
  alignAngle: number;
  color: string;
}

const ORBIT_SPECS: OrbitSpec[] = [
  // Planet 1: Inner, fastest — Routes
  {
    id: 'routes',
    rx: 208,
    rz: 138,
    tiltX: 0.34,
    tiltZ: -0.15,
    speed: 0.42,
    baseAngle: 2.55,
    alignAngle: 2.65,
    color: '#00D8FF',
  },
  // Planet 2: Middle — Hubs (Saturn-style ringed world)
  {
    id: 'hubs',
    rx: 294,
    rz: 184,
    tiltX: 0.3,
    tiltZ: 0.14,
    speed: 0.27,
    baseAngle: -0.45,
    alignAngle: -0.52,
    color: '#A78BFA',
  },
  // Planet 3: Outer, widest — Docks
  {
    id: 'docks',
    rx: 378,
    rz: 222,
    tiltX: 0.26,
    tiltZ: -0.05,
    speed: 0.19,
    baseAngle: 0.92,
    alignAngle: 0.78,
    color: '#00E58F',
  },
];

const FOCAL = 780;

function project3D(
  theta: number,
  spec: OrbitSpec,
  scaleFactor: number,
  cx: number,
  cy: number
) {
  const rx = spec.rx * scaleFactor;
  const rz = spec.rz * scaleFactor;
  const lx = rx * Math.cos(theta);
  const lz = rz * Math.sin(theta);

  // Tilt around X axis (vertical opening)
  const y1 = -lz * Math.sin(spec.tiltX);
  const z1 = lz * Math.cos(spec.tiltX);

  // Tilt around Z axis (inclined plane)
  const x = lx * Math.cos(spec.tiltZ) - y1 * Math.sin(spec.tiltZ);
  const y = lx * Math.sin(spec.tiltZ) + y1 * Math.cos(spec.tiltZ);
  const z = z1;

  const persp = FOCAL / (FOCAL + z);
  return {
    sx: cx + x * persp,
    sy: cy + y * persp,
    z,
    persp,
  };
}

function buildSplitOrbitPaths(
  spec: OrbitSpec,
  scaleFactor: number,
  cx: number,
  cy: number
): { backD: string; frontD: string } {
  const steps = 96;
  const backParts: string[] = [];
  const frontParts: string[] = [];

  for (let i = 0; i < steps; i += 1) {
    const t0 = (i / steps) * Math.PI * 2;
    const t1 = ((i + 1) / steps) * Math.PI * 2;
    const p0 = project3D(t0, spec, scaleFactor, cx, cy);
    const p1 = project3D(t1, spec, scaleFactor, cx, cy);
    const seg = `M${p0.sx.toFixed(1)} ${p0.sy.toFixed(1)}L${p1.sx.toFixed(1)} ${p1.sy.toFixed(1)}`;
    if ((p0.z + p1.z) * 0.5 >= 0) {
      backParts.push(seg);
    } else {
      frontParts.push(seg);
    }
  }
  return { backD: backParts.join(''), frontD: frontParts.join('') };
}

const CHIP_TONE_CLASSES: Record<SolarPlanetData['chipTone'], string> = {
  cyan: 'border-[#00D8FF]/55 bg-[#020512]/88 text-[#67E8F9]',
  violet: 'border-[#A78BFA]/55 bg-[#020512]/88 text-[#DDD6FE]',
  emerald: 'border-[#00E58F]/55 bg-[#020512]/88 text-[#6EE7B7]',
  amber: 'border-[#FF8C1A]/60 bg-[#020512]/90 text-[#FDBA74]',
  red: 'border-[#EF4444]/70 bg-[#020512]/92 text-[#FCA5A5] animate-pulse',
};

function PlanetSphereVisual({
  id,
  shadeRef,
  sizePx,
}: {
  id: SolarPlanetData['id'];
  shadeRef: (el: HTMLDivElement | null) => void;
  sizePx: number;
}) {
  if (id === 'routes') {
    // Ocean Blue / Electric Cyan world with swirling latitude bands + truck satellite
    return (
      <div className="relative" style={{ width: sizePx, height: sizePx }}>
        {/* Atmospheric glow halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-2 rounded-full opacity-70"
          style={{
            background:
              'radial-gradient(circle, rgba(0,216,255,0.45) 36%, rgba(30,107,255,0.18) 60%, transparent 74%)',
          }}
        />
        {/* Planet body */}
        <div
          className="relative w-full h-full rounded-full overflow-hidden border border-[#67E8F9]/55 shadow-[0_0_24px_rgba(0,216,255,0.45)] flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at 38% 35%, #38BDF8 0%, #1E6BFF 44%, #0B2C7A 78%, #030B24 100%)',
          }}
        >
          {/* Swirling latitude route bands */}
          <svg
            aria-hidden="true"
            viewBox="0 0 64 64"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-50 nexus-meridian-spin"
          >
            <ellipse cx="32" cy="20" rx="28" ry="6" fill="none" stroke="#67E8F9" strokeWidth="1.2" strokeDasharray="8 5" />
            <ellipse cx="32" cy="32" rx="31" ry="8" fill="none" stroke="#BAE6FD" strokeWidth="1.4" strokeDasharray="12 6" />
            <ellipse cx="32" cy="45" rx="26" ry="5.5" fill="none" stroke="#38BDF8" strokeWidth="1.1" strokeDasharray="6 5" />
          </svg>
          {/* Dynamic Sun-facing 3D crescent shading */}
          <div
            ref={shadeRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
          />
          <Route className="relative z-10 h-5 w-5 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]" />
        </div>
        {/* Orbiting glowing truck-satellite dot */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3.5 nexus-sat-orbit"
        >
          <span
            className="absolute left-1/2 -top-0.5 -translate-x-1/2 h-2 w-2 rounded-full bg-[#67E8F9]"
            style={{ boxShadow: '0 0 10px #00D8FF' }}
          />
        </div>
      </div>
    );
  }

  if (id === 'hubs') {
    // Violet / Indigo Saturn-style double-ringed planet with front/back ring layering + tiny moons
    return (
      <div className="relative flex items-center justify-center" style={{ width: sizePx, height: sizePx }}>
        {/* Atmospheric glow halo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-2.5 rounded-full opacity-65"
          style={{
            background:
              'radial-gradient(circle, rgba(167,139,250,0.42) 34%, rgba(124,58,237,0.18) 58%, transparent 74%)',
          }}
        />
        {/* Back half of Saturn double planetary ring */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0"
          style={{
            width: sizePx * 1.9,
            height: sizePx * 0.66,
            transform: 'translate(-50%, -50%) rotate(-18deg)',
            clipPath: 'inset(0 0 50% 0)',
          }}
        >
          <div className="absolute inset-0 rounded-[50%] border-[3px] border-[#C4B5FD]/55" />
          <div className="absolute inset-[5px] rounded-[50%] border border-[#67E8F9]/55" />
        </div>

        {/* Planet sphere */}
        <div
          className="relative z-10 w-full h-full rounded-full overflow-hidden border border-[#C4B5FD]/60 shadow-[0_0_24px_rgba(124,58,237,0.48)] flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at 40% 35%, #DDD6FE 0%, #8B5CF6 36%, #4C1D95 72%, #1E0B3D 100%)',
          }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 64 64"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-40"
          >
            <ellipse cx="32" cy="22" rx="30" ry="5" fill="none" stroke="#67E8F9" strokeWidth="2.2" />
            <ellipse cx="32" cy="36" rx="32" ry="6" fill="none" stroke="#C4B5FD" strokeWidth="2.5" />
            <ellipse cx="32" cy="48" rx="25" ry="4" fill="none" stroke="#A78BFA" strokeWidth="1.6" />
          </svg>
          <div
            ref={shadeRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
          />
          <WarehouseIcon className="relative z-10 h-5 w-5 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]" />
        </div>

        {/* Front half of Saturn double planetary ring */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-20"
          style={{
            width: sizePx * 1.9,
            height: sizePx * 0.66,
            transform: 'translate(-50%, -50%) rotate(-18deg)',
            clipPath: 'inset(50% 0 0 0)',
          }}
        >
          <div
            className="absolute inset-0 rounded-[50%] border-[3px] border-[#C4B5FD]/80"
            style={{ boxShadow: '0 0 12px rgba(167,139,250,0.5)' }}
          />
          <div className="absolute inset-[5px] rounded-[50%] border border-[#67E8F9]/75" />
        </div>

        {/* Tiny hub moons */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-4 nexus-sat-orbit-slow z-30"
        >
          <span
            className="absolute right-1 top-1/4 h-1.5 w-1.5 rounded-full bg-[#DDD6FE]"
            style={{ boxShadow: '0 0 8px #C4B5FD' }}
          />
          <span
            className="absolute left-1 bottom-1/4 h-1.5 w-1.5 rounded-full bg-[#67E8F9]"
            style={{ boxShadow: '0 0 8px #00D8FF' }}
          />
        </div>
      </div>
    );
  }

  // Planet 3: Emerald / Amber tech-world with latitude grid lines + bay-shuttle node
  return (
    <div className="relative" style={{ width: sizePx, height: sizePx }}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-2 rounded-full opacity-70"
        style={{
          background:
            'radial-gradient(circle, rgba(0,229,143,0.42) 34%, rgba(255,140,26,0.2) 60%, transparent 74%)',
        }}
      />
      <div
        className="relative w-full h-full rounded-full overflow-hidden border border-[#6EE7B7]/60 shadow-[0_0_24px_rgba(0,229,143,0.45)] flex items-center justify-center"
        style={{
          background:
            'radial-gradient(circle at 38% 34%, #6EE7B7 0%, #059669 44%, #064E3B 78%, #021C16 100%)',
        }}
      >
        {/* Subtle glowing latitude/longitude tech grid */}
        <svg
          aria-hidden="true"
          viewBox="0 0 64 64"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-45"
        >
          <ellipse cx="32" cy="32" rx="30" ry="12" fill="none" stroke="#FDE68A" strokeWidth="1" />
          <ellipse cx="32" cy="32" rx="14" ry="30" fill="none" stroke="#6EE7B7" strokeWidth="1" />
          <line x1="2" y1="32" x2="62" y2="32" stroke="#FBBF24" strokeWidth="0.9" strokeDasharray="4 3" />
        </svg>
        <div
          ref={shadeRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
        />
        <DockDoorIcon className="relative z-10 h-5 w-5 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]" />
      </div>
      {/* Orbiting bay-shuttle node */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-3.5 nexus-sat-orbit-slow"
      >
        <span
          className="absolute left-1/2 -bottom-0.5 -translate-x-1/2 h-2 w-2 rounded-full bg-[#FBBF24]"
          style={{ boxShadow: '0 0 10px #FF8C1A' }}
        />
      </div>
    </div>
  );
}

export const SolarOrbitalStage = memo(function SolarOrbitalStage({
  routesData,
  hubsData,
  docksData,
  orbiting,
  simStage,
  simNonce,
  solveMs,
  onSimulate,
}: SolarOrbitalStageProps) {
  const planets = [routesData, hubsData, docksData];
  const stageRef = useRef<HTMLDivElement | null>(null);
  const planetRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const shadeRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const backOrbitRefs = useRef<Array<SVGPathElement | null>>([null, null, null]);
  const frontOrbitRefs = useRef<Array<SVGPathElement | null>>([null, null, null]);
  const beamRefs = useRef<Array<SVGLineElement | null>>([null, null, null]);
  const trailRefs = useRef<Array<SVGPolylineElement | null>>([null, null, null]);
  const alignTriRef = useRef<SVGPolygonElement | null>(null);

  const trailsBufRef = useRef<Array<Array<{ x: number; y: number }>>>([[], [], []]);
  const hoverIdxRef = useRef<number | null>(null);
  const orbitingRef = useRef(orbiting);
  orbitingRef.current = orbiting;
  const simStageRef = useRef<SolarSimStage>(simStage);
  simStageRef.current = simStage;

  const anglesRef = useRef<number[]>(ORBIT_SPECS.map((s) => s.baseAngle));
  const [stageSize, setStageSize] = useState({ w: 920, h: 430 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      setStageSize({
        w: Math.max(300, el.clientWidth),
        h: Math.max(300, el.clientHeight),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isMobile = stageSize.w < 640;
  const scaleFactor = Math.min(1.06, Math.max(0.39, stageSize.w / 880));
  const sunSize = isMobile ? 108 : Math.round(Math.min(156, Math.max(122, stageSize.w * 0.165)));
  const planetSize = isMobile ? 48 : 62;

  // Rebuild split back/front 3D orbit SVG paths whenever stage resizes
  useEffect(() => {
    const cx = stageSize.w * 0.5;
    const cy = stageSize.h * 0.5;
    ORBIT_SPECS.forEach((spec, idx) => {
      const { backD, frontD } = buildSplitOrbitPaths(spec, scaleFactor, cx, cy);
      backOrbitRefs.current[idx]?.setAttribute('d', backD);
      frontOrbitRefs.current[idx]?.setAttribute('d', frontD);
    });
  }, [stageSize, scaleFactor]);

  // 60fps true 3D orbital projection loop (direct DOM updates, zero React re-renders)
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;
    let lastTs = performance.now();

    const step = (ts: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const el = stageRef.current;
      if (!el) return;

      const w = el.clientWidth;
      const h = el.clientHeight;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const sFactor = Math.min(1.06, Math.max(0.39, w / 880));

      const stageState = simStageRef.current;
      const isWarp = stageState === 'warp';
      const isSettle = stageState === 'settle';
      const isIgnite = stageState === 'ignition';
      const isShock = stageState === 'shockwave';

      const hoverSlow = hoverIdxRef.current !== null ? 0.12 : 1;
      const speedMul = isWarp
        ? 5.4
        : isShock
          ? 2.2
          : isIgnite
            ? 1.5
            : isSettle
              ? 1.35
              : 1;

      const points: Array<{ sx: number; sy: number }> = [];

      ORBIT_SPECS.forEach((spec, idx) => {
        if (!prefersReducedMotion) {
          if (isWarp) {
            anglesRef.current[idx] += spec.speed * dtSec * speedMul;
          } else if (isSettle) {
            // Smooth pull toward aligned crisp angles
            const cur = anglesRef.current[idx];
            anglesRef.current[idx] = cur + spec.speed * dtSec * speedMul * 0.65;
          } else if (orbitingRef.current) {
            anglesRef.current[idx] += spec.speed * dtSec * speedMul * hoverSlow;
          }
        }

        const p = project3D(anglesRef.current[idx], spec, sFactor, cx, cy);
        points.push({ sx: p.sx, sy: p.sy });

        // Depth occlusion: z < 0 is in front of Sun (zIndex 30), z >= 0 is behind (zIndex 10)
        const inFront = p.z < 0;
        const pScale = Math.min(1.18, Math.max(0.76, p.persp * 1.02));
        const pOpacity = inFront ? 1 : Math.max(0.68, 0.9 - p.z / 700);
        const pBrightness = inFront ? 1.06 : Math.max(0.74, 0.92 - p.z / 900);

        const pEl = planetRefs.current[idx];
        if (pEl) {
          pEl.style.transform = `translate3d(${p.sx.toFixed(1)}px, ${p.sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${pScale.toFixed(3)})`;
          pEl.style.zIndex = inFront ? '30' : '10';
          pEl.style.opacity = pOpacity.toFixed(3);
          pEl.style.filter = `brightness(${pBrightness.toFixed(2)})`;
        }

        // Dynamic Sun-facing 3D crescent lighting shading
        const shadeEl = shadeRefs.current[idx];
        if (shadeEl) {
          const dx = cx - p.sx;
          const dy = cy - p.sy;
          const len = Math.max(1, Math.hypot(dx, dy));
          const nx = dx / len;
          const ny = dy / len;
          const hx = 50 + nx * 38;
          const hy = 50 + ny * 38;
          shadeEl.style.background = `radial-gradient(circle at ${hx.toFixed(0)}% ${hy.toFixed(0)}%, rgba(255,250,230,0.42) 0%, rgba(255,220,145,0.12) 28%, rgba(2,5,18,0.22) 58%, rgba(2,5,18,0.78) 94%)`;
        }

        // Energy beam from Sun to planet (Stage 2)
        const beamEl = beamRefs.current[idx];
        if (beamEl) {
          beamEl.setAttribute('x1', cx.toFixed(1));
          beamEl.setAttribute('y1', cy.toFixed(1));
          beamEl.setAttribute('x2', p.sx.toFixed(1));
          beamEl.setAttribute('y2', p.sy.toFixed(1));
        }

        // Curved comet warp trail buffer (Stage 3)
        const buf = trailsBufRef.current[idx];
        if (isWarp || isShock) {
          buf.push({ x: p.sx, y: p.sy });
          if (buf.length > 14) buf.shift();
        } else if (buf.length > 0) {
          buf.shift();
        }
        const trailEl = trailRefs.current[idx];
        if (trailEl) {
          trailEl.setAttribute(
            'points',
            buf.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')
          );
          trailEl.style.opacity = isWarp ? '0.85' : isShock ? '0.45' : '0';
        }
      });

      // Pulsing alignment triangle linking all 3 planets during Stage 3 warp
      if (alignTriRef.current && points.length === 3) {
        alignTriRef.current.setAttribute(
          'points',
          points.map((pt) => `${pt.sx.toFixed(1)},${pt.sy.toFixed(1)}`).join(' ')
        );
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const showBeams = simStage === 'shockwave' || simStage === 'warp';
  const showWarp = simStage === 'warp';
  const showShockwaves = simStage === 'shockwave';
  const showDeltas = solveMs !== null && (simStage === 'settle' || simStage === 'idle');
  const brightRings = simStage === 'ignition' || simStage === 'shockwave' || simStage === 'warp';

  return (
    <div className="relative w-full">
      {/* Camera Zoom + Tilt Stage Container (Stage 1..4) */}
      <div
        ref={stageRef}
        className="relative w-full max-w-[960px] h-[340px] sm:h-[420px] md:h-[450px] mx-auto transition-transform duration-700 ease-out"
        style={{
          perspective: '1100px',
          transform:
            simStage === 'ignition' || simStage === 'shockwave'
              ? 'scale(1.06) rotateX(3deg)'
              : simStage === 'warp'
                ? 'scale(1.03) rotateX(-2deg)'
                : 'scale(1)',
        }}
      >
        {/* BACK HALF of 3D Orbit Rings (zIndex 5 — BEHIND the Sun!) */}
        <svg
          aria-hidden="true"
          width={stageSize.w}
          height={stageSize.h}
          className="pointer-events-none absolute inset-0 w-full h-full z-[5] overflow-visible"
        >
          {ORBIT_SPECS.map((spec, idx) => (
            <path
              key={`back-${spec.id}`}
              ref={(el) => {
                backOrbitRefs.current[idx] = el;
              }}
              fill="none"
              stroke={spec.color}
              strokeOpacity={brightRings ? '0.62' : '0.24'}
              strokeWidth={brightRings ? '1.8' : '1.1'}
              strokeDasharray="5 5"
              className="transition-all duration-300"
            />
          ))}
        </svg>

        {/* Comet Warp Trails & Inter-Planet Alignment Triangle (zIndex 16) */}
        <svg
          aria-hidden="true"
          width={stageSize.w}
          height={stageSize.h}
          className="pointer-events-none absolute inset-0 w-full h-full z-[16] overflow-visible"
        >
          {ORBIT_SPECS.map((spec, idx) => (
            <polyline
              key={`trail-${spec.id}`}
              ref={(el) => {
                trailRefs.current[idx] = el;
              }}
              fill="none"
              stroke={spec.color}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-opacity duration-300"
              style={{
                opacity: 0,
                filter: `drop-shadow(0 0 8px ${spec.color})`,
              }}
            />
          ))}

          {showWarp && (
            <polygon
              ref={alignTriRef}
              fill="rgba(0,216,255,0.06)"
              stroke="#00D8FF"
              strokeWidth="1.4"
              strokeDasharray="6 4"
              className="animate-pulse"
              style={{ filter: 'drop-shadow(0 0 10px rgba(0,216,255,0.65))' }}
            />
          )}

          {showBeams &&
            ORBIT_SPECS.map((spec, idx) => (
              <line
                key={`beam-${simNonce}-${spec.id}`}
                ref={(el) => {
                  beamRefs.current[idx] = el;
                }}
                stroke={spec.color}
                strokeLinecap="round"
                className="nexus-beam-flash"
                style={{ filter: `drop-shadow(0 0 10px ${spec.color})` }}
              />
            ))}
        </svg>

        {/* Tilted 3D Solar Shockwave Rings (Stage 2: Gold -> Cyan -> Violet) */}
        {showShockwaves && (
          <div
            key={`shock-${simNonce}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[18]"
            style={{ perspective: '900px' }}
          >
            <span
              className="absolute left-1/2 top-1/2 h-[170px] w-[170px] rounded-full border-2 border-[#FBBF24] nexus-solar-shock-3d"
              style={{ boxShadow: '0 0 32px rgba(251,191,36,0.85)' }}
            />
            <span
              className="absolute left-1/2 top-1/2 h-[170px] w-[170px] rounded-full border-2 border-[#00D8FF] nexus-solar-shock-3d"
              style={{
                animationDelay: '130ms',
                boxShadow: '0 0 32px rgba(0,216,255,0.85)',
              }}
            />
            <span
              className="absolute left-1/2 top-1/2 h-[170px] w-[170px] rounded-full border-2 border-[#A78BFA] nexus-solar-shock-3d"
              style={{
                animationDelay: '260ms',
                boxShadow: '0 0 32px rgba(167,139,250,0.85)',
              }}
            />
          </div>
        )}

        {/* CENTRAL NEXUS SUN (zIndex 20) */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[20]">
          <div
            className="relative flex items-center justify-center group"
            style={{ width: sunSize + 54, height: sunSize + 54 }}
          >
            {/* Outer Animated Solar Corona Rays */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full nexus-sun-corona transition-transform duration-300 group-hover:scale-110"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(251,191,36,0.28), transparent 14%, rgba(0,216,255,0.26) 28%, transparent 42%, rgba(255,140,26,0.3) 56%, transparent 70%, rgba(124,58,237,0.24) 84%, transparent)',
                filter: 'blur(12px)',
              }}
            />

            {/* Electric-Cyan Outer Quantum Rim Ring */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute rounded-full border border-[#00D8FF]/65 transition-all duration-300 group-hover:border-[#00D8FF]"
              style={{
                width: sunSize + 20,
                height: sunSize + 20,
                boxShadow:
                  simStage !== 'idle'
                    ? '0 0 42px rgba(0,216,255,0.75), inset 0 0 22px rgba(251,191,36,0.45)'
                    : '0 0 24px rgba(0,216,255,0.38)',
              }}
            />

            {/* Interactive Radiant NEXUS Sun Core Button */}
            <button
              type="button"
              onClick={onSimulate}
              disabled={simStage !== 'idle'}
              aria-label="Run Joint Quantum-Inspired Simulation"
              style={{ width: sunSize, height: sunSize }}
              className={cn(
                'relative rounded-full overflow-hidden flex flex-col items-center justify-center text-center cursor-pointer transition-transform duration-300 hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#FDE68A]',
                simStage === 'ignition' || simStage === 'shockwave'
                  ? 'nexus-orb-flare'
                  : ''
              )}
            >
              {/* Multi-layer Hot White-Gold -> Amber-Orange Plasma Core */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle at 42% 38%, #FFFBEB 0%, #FDE68A 18%, #F59E0B 48%, #EA580C 78%, #7C2D12 100%)',
                  boxShadow:
                    '0 0 60px rgba(251,191,36,0.68), 0 0 110px rgba(234,88,12,0.42), inset 0 0 26px rgba(255,251,235,0.65)',
                }}
              />
              {/* Slowly Rotating Conic Granulation / Swirling Plasma Texture */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[-12%] nexus-sun-plasma opacity-45 mix-blend-overlay"
                style={{
                  background:
                    'conic-gradient(from 0deg, #FFFBEB, #EA580C, #FDE68A, #9A3412, #FBBF24, #EA580C, #FFFBEB)',
                }}
              />
              {/* Subtle Quantum Dark Vignette for Crisp Wordmark Contrast */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(15,23,42,0.55) 0%, rgba(15,23,42,0.18) 54%, transparent 82%)',
                }}
              />

              <span className="relative z-10 font-display font-bold text-[19px] sm:text-[24px] tracking-[0.1em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
                NEXUS
              </span>
              <span className="relative z-10 mt-1 rounded-full bg-[#020512]/72 border border-[#FDE68A]/55 px-2 py-0.5 font-mono text-[7.5px] sm:text-[8.5px] font-bold tracking-[0.08em] text-[#FDE68A]">
                {simStage !== 'idle' ? 'SIMULATING...' : 'TAP TO SIMULATE'}
              </span>
            </button>
          </div>
        </div>

        {/* FRONT HALF of 3D Orbit Rings (zIndex 25 — IN FRONT of the Sun!) */}
        <svg
          aria-hidden="true"
          width={stageSize.w}
          height={stageSize.h}
          className="pointer-events-none absolute inset-0 w-full h-full z-[25] overflow-visible"
        >
          {ORBIT_SPECS.map((spec, idx) => (
            <path
              key={`front-${spec.id}`}
              ref={(el) => {
                frontOrbitRefs.current[idx] = el;
              }}
              fill="none"
              stroke={spec.color}
              strokeOpacity={brightRings ? '0.88' : '0.45'}
              strokeWidth={brightRings ? '2.2' : '1.35'}
              className="transition-all duration-300"
              style={{
                filter: brightRings ? `drop-shadow(0 0 6px ${spec.color})` : undefined,
              }}
            />
          ))}
        </svg>

        {/* 3 REAL-3D ORBITING PLANETS (zIndex dynamically flips 10 behind Sun / 30 in front of Sun) */}
        {planets.map((p, idx) => (
          <div
            key={p.id}
            ref={(el) => {
              planetRefs.current[idx] = el;
            }}
            onMouseEnter={() => {
              hoverIdxRef.current = idx;
            }}
            onMouseLeave={() => {
              if (hoverIdxRef.current === idx) hoverIdxRef.current = null;
            }}
            className="absolute left-0 top-0 will-change-transform"
          >
            <button
              type="button"
              onClick={p.onClick}
              onFocus={() => {
                hoverIdxRef.current = idx;
              }}
              onBlur={() => {
                if (hoverIdxRef.current === idx) hoverIdxRef.current = null;
              }}
              className="group flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
            >
              {/* Post-Simulation Floating Delta Badge */}
              {showDeltas && (
                <span className="pointer-events-none mb-0.5 whitespace-nowrap rounded-full border border-[#00E58F]/60 bg-[#020512]/92 px-2 py-0.5 font-mono text-[8.5px] sm:text-[9px] font-semibold text-[#6EE7B7] shadow-[0_0_12px_rgba(0,229,143,0.4)]">
                  {p.deltaText}
                </span>
              )}

              <PlanetSphereVisual
                id={p.id}
                sizePx={planetSize}
                shadeRef={(el) => {
                  shadeRefs.current[idx] = el;
                }}
              />

              {/* Crisp Upright Planet Name + Live Chip */}
              <span className="mt-0.5 font-display text-[12px] sm:text-[13px] font-bold text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)] group-hover:text-[#00D8FF] transition-colors">
                {p.title}
              </span>
              <span
                className={cn(
                  'whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[8.5px] sm:text-[9.5px] font-semibold tabular-nums backdrop-blur-md shadow-lg',
                  CHIP_TONE_CLASSES[p.chipTone]
                )}
              >
                {p.chip}
              </span>
            </button>
          </div>
        ))}
      </div>

      {/* Compact Stage Status / Solve Time Pill */}
      {(simStage !== 'idle' || solveMs !== null) && (
        <div className="flex justify-center -mt-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#00E58F]/45 bg-[#020512]/88 px-3 py-1 font-mono text-[10px] backdrop-blur-md">
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                simStage !== 'idle' ? 'bg-[#FBBF24] animate-ping' : 'bg-[#00E58F]'
              )}
            />
            <span className="tabular-nums text-[#6EE7B7] font-semibold">
              {simStage === 'ignition'
                ? 'Stage 1/4 · Solar Ignition'
                : simStage === 'shockwave'
                  ? 'Stage 2/4 · Shockwave & Energy Beams'
                  : simStage === 'warp'
                    ? 'Stage 3/4 · Warp Orbit & Alignment'
                    : simStage === 'settle'
                      ? `Stage 4/4 · Settled · ${solveMs ?? 0} ms`
                      : `Updated · ${solveMs} ms`}
            </span>
            <span className="text-[var(--ink-muted)]">·</span>
            <span className="text-[#BAE6FD]">Quantum-Inspired Sim</span>
          </div>
        </div>
      )}
    </div>
  );
});
