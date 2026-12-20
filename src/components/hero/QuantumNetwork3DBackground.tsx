import { memo, useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  angle: number;
  dist: number;
  layer: 0 | 1 | 2; // 0=far, 1=mid, 2=near
  size: number;
  color: string;
  phase: number;
  twinkleSpeed: number;
}

interface DustDot {
  angle: number;
  radiusRatio: number;
  speed: number;
  size: number;
  alpha: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  color: string;
}

interface SparkBurst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  color: string;
}

const STAR_COLORS = ['#E0F2FE', '#BAE6FD', '#93C5FD', '#C4B5FD', '#FDE68A', '#67E8F9'];
const SPARK_COLORS = ['#FDE68A', '#FBBF24', '#00D8FF', '#38BDF8', '#A78BFA'];

interface QuantumNetwork3DBackgroundProps {
  warpActive?: boolean;
  boomNonce?: number;
}

export const QuantumNetwork3DBackground = memo(function QuantumNetwork3DBackground({
  warpActive = false,
  boomNonce = 0,
}: QuantumNetwork3DBackgroundProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const warpRef = useRef(warpActive);
  warpRef.current = warpActive;

  const burstQueueRef = useRef(0);
  useEffect(() => {
    if (boomNonce > 0) {
      burstQueueRef.current += 1;
    }
  }, [boomNonce]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      width = Math.max(1, container.clientWidth || window.innerWidth);
      height = Math.max(1, container.clientHeight || window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // 3-layer parallax starfield (~210 twinkling stars)
    const totalStars = Math.min(220, Math.max(120, Math.floor((width * height) / 5800)));
    const stars: Star[] = Array.from({ length: totalStars }, (_, i) => {
      const layer = (i % 3) as 0 | 1 | 2;
      const sx = ((i * 137.508) % 100) * (width / 100);
      const sy = ((i * 61.803 + (layer * 17)) % 100) * (height / 100);
      const dx = sx - width * 0.5;
      const dy = sy - height * 0.46;
      return {
        x: sx,
        y: sy,
        angle: Math.atan2(dy, dx),
        dist: Math.hypot(dx, dy) + 10,
        layer,
        size: layer === 0 ? 0.65 + (i % 2) * 0.3 : layer === 1 ? 1.05 + (i % 2) * 0.45 : 1.55 + (i % 3) * 0.45,
        color: STAR_COLORS[i % STAR_COLORS.length],
        phase: i * 0.47,
        twinkleSpeed: 0.0012 + layer * 0.0007 + (i % 5) * 0.0002,
      };
    });

    // Faint distant outer asteroid / dust ring dots
    const dustDots: DustDot[] = Array.from({ length: 68 }, (_, i) => ({
      angle: (i / 68) * Math.PI * 2 + (i % 3) * 0.04,
      radiusRatio: 0.43 + ((i * 13) % 11) * 0.014,
      speed: 0.0002 + (i % 4) * 0.00004,
      size: 0.7 + (i % 3) * 0.45,
      alpha: 0.1 + (i % 4) * 0.04,
    }));

    const shooters: ShootingStar[] = [];
    const sparks: SparkBurst[] = [];
    let nextShooterAt = 2400;
    let warpAmount = 0;

    const spawnBurst = () => {
      const cx = width * 0.5;
      const cy = height * 0.46;
      const count = 42;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
        const spd = 2.4 + Math.random() * 5.6;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd * 0.72,
          size: 1.6 + Math.random() * 2.2,
          life: 1,
          color: SPARK_COLORS[i % SPARK_COLORS.length],
        });
      }
    };

    const spawnShooter = () => {
      const fromLeft = Math.random() > 0.35;
      const x = fromLeft ? Math.random() * width * 0.45 : width * 0.55 + Math.random() * width * 0.35;
      const y = Math.random() * height * 0.32;
      shooters.push({
        x,
        y,
        vx: (fromLeft ? 1 : -1) * (5.2 + Math.random() * 2.6),
        vy: 2.2 + Math.random() * 1.4,
        len: 64 + Math.random() * 44,
        life: 1,
        color: Math.random() > 0.45 ? '#67E8F9' : '#FDE68A',
      });
    };

    let raf = 0;
    let lastTs = performance.now();

    const draw = (ts: number) => {
      const dt = Math.min(50, Math.max(1, ts - lastTs));
      lastTs = ts;
      const cx = width * 0.5;
      const cy = height * 0.46;
      const maxDist = Math.hypot(width, height) * 0.56;

      if (burstQueueRef.current > 0) {
        burstQueueRef.current = 0;
        if (!prefersReducedMotion) spawnBurst();
      }

      // Smoothly ramp warp drift on/off during Simulate sequence
      const targetWarp = warpRef.current && !prefersReducedMotion ? 1 : 0;
      warpAmount += (targetWarp - warpAmount) * Math.min(1, dt * 0.008);

      ctx.clearRect(0, 0, width, height);

      // 1. Faint distant outer asteroid / dust ring dots
      const ringRx = Math.min(width * 0.48, 560);
      const ringRy = ringRx * 0.34;
      for (const d of dustDots) {
        if (!prefersReducedMotion) d.angle += d.speed * dt * (1 + warpAmount * 2.5);
        const rx = ringRx * (d.radiusRatio / 0.47);
        const ry = ringRy * (d.radiusRatio / 0.47);
        const dx = cx + Math.cos(d.angle) * rx;
        const dy = cy + Math.sin(d.angle) * ry;
        ctx.globalAlpha = d.alpha;
        ctx.beginPath();
        ctx.arc(dx, dy, d.size, 0, Math.PI * 2);
        ctx.fillStyle = d.size > 1.3 ? '#FDE68A' : '#93C5FD';
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 2. 3-Layer Parallax Moving Starfield (with radial warp streak during Simulate)
      for (const s of stars) {
        const layerSpeed = s.layer === 0 ? 0.008 : s.layer === 1 ? 0.018 : 0.032;
        if (!prefersReducedMotion) {
          // Gentle outward drift + warp surge
          s.dist += layerSpeed * dt * (1 + warpAmount * 14);
          s.x = cx + Math.cos(s.angle) * s.dist;
          s.y = cy + Math.sin(s.angle) * s.dist * 0.88;
          if (s.dist > maxDist || s.x < -20 || s.x > width + 20 || s.y < -20 || s.y > height + 20) {
            s.dist = 34 + Math.random() * 140;
            s.angle = Math.random() * Math.PI * 2;
            s.x = cx + Math.cos(s.angle) * s.dist;
            s.y = cy + Math.sin(s.angle) * s.dist * 0.88;
          }
        }

        const twinkle = 0.55 + 0.45 * Math.sin(ts * s.twinkleSpeed + s.phase);
        const baseAlpha = s.layer === 0 ? 0.34 : s.layer === 1 ? 0.58 : 0.82;
        ctx.globalAlpha = baseAlpha * twinkle;

        if (warpAmount > 0.08) {
          const streakLen = (6 + s.layer * 8) * warpAmount;
          const x2 = s.x - Math.cos(s.angle) * streakLen;
          const y2 = s.y - Math.sin(s.angle) * streakLen * 0.88;
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(s.x, s.y);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.size * 0.9;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fillStyle = s.color;
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // 3. Occasional subtle shooting stars / faint comet streaks
      if (!prefersReducedMotion) {
        if (ts >= nextShooterAt && shooters.length < 2) {
          spawnShooter();
          nextShooterAt = ts + 4500 + Math.random() * 5500;
        }
        for (let i = shooters.length - 1; i >= 0; i -= 1) {
          const sh = shooters[i];
          sh.x += sh.vx;
          sh.y += sh.vy;
          sh.life -= 0.016;
          if (sh.life <= 0) {
            shooters.splice(i, 1);
            continue;
          }
          const grad = ctx.createLinearGradient(
            sh.x,
            sh.y,
            sh.x - sh.vx * (sh.len / 6),
            sh.y - sh.vy * (sh.len / 6)
          );
          grad.addColorStop(0, sh.color);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = Math.max(0, sh.life * 0.65);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sh.x, sh.y);
          ctx.lineTo(sh.x - sh.vx * (sh.len / 6), sh.y - sh.vy * (sh.len / 6));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // 4. Golden/Cyan/Violet Star Spark Burst (Stage 2 of Simulate)
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const p = sparks[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.955;
        p.vy *= 0.955;
        p.life -= 0.016;
        if (p.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.6, 0, Math.PI * 2);
        ctx.fillStyle = `${p.color}28`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + p.life * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!prefersReducedMotion) {
        raf = requestAnimationFrame(draw);
      }
    };

    if (prefersReducedMotion) {
      draw(0);
    } else {
      raf = requestAnimationFrame(draw);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
      style={{
        background:
          'linear-gradient(180deg, #020512 0%, #04081A 52%, #081130 100%)',
      }}
    >
      {/* Soft Diagonal Deep-Space Nebula Clouds */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 58% 42% at 24% 26%, rgba(30,107,255,0.16), transparent 68%), radial-gradient(ellipse 52% 40% at 78% 72%, rgba(124,58,237,0.16), transparent 68%), radial-gradient(ellipse 38% 30% at 50% 46%, rgba(251,191,36,0.09), transparent 70%)',
        }}
      />

      {/* 3-Layer Parallax Moving Starfield + Comets + Dust Ring + Burst */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
});
