import { memo, useEffect, useRef } from 'react';

interface StarParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  phase: number;
  depth: number; // 0.3 distant star .. 1.0 closer node
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number; // 1 -> 0
  size: number;
  color: string;
}

const NODE_COLORS = ['#1E6BFF', '#00D8FF', '#7C3AED', '#00E58F'];
const BURST_COLORS = ['#00D8FF', '#1E6BFF', '#7C3AED', '#00E58F'];

interface QuantumNetwork3DBackgroundProps {
  boomNonce?: number;
}

export const QuantumNetwork3DBackground = memo(function QuantumNetwork3DBackground({
  boomNonce = 0,
}: QuantumNetwork3DBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const burstQueueRef = useRef<number>(0);

  useEffect(() => {
    if (boomNonce > 0) {
      burstQueueRef.current += 1;
    }
  }, [boomNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Depth-layered distant stars + subtle glowing telemetry nodes
    const starCount = Math.min(72, Math.max(36, Math.floor(width / 24)));
    const stars: StarParticle[] = Array.from({ length: starCount }, (_, i) => {
      const isNode = i % 3 === 0;
      const depth = isNode ? 0.68 + ((i * 19) % 32) / 100 : 0.25 + ((i * 13) % 40) / 100;
      return {
        x: ((i * 137.508) % 100) * (width / 100),
        y: ((i * 61.803) % 100) * (height / 100),
        vx: ((((i % 7) - 3) * 0.05) || 0.04) * depth,
        vy: ((((i + 3) % 7) - 3) * 0.045 || -0.035) * depth,
        radius: isNode ? 1.5 + (i % 3) * 0.55 : 0.7 + (i % 2) * 0.45,
        color: isNode ? NODE_COLORS[i % NODE_COLORS.length] : '#BAE6FD',
        phase: i * 0.7,
        depth,
      };
    });

    const telemetryNodes = stars.filter((s) => s.depth >= 0.68);
    const bursts: BurstParticle[] = [];

    const spawnBoomBurst = () => {
      const cx = width * 0.5;
      const cy = Math.min(height * 0.44, 380);
      const count = 34;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
        const speed = 2.6 + Math.random() * 5.2;
        bursts.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.78,
          life: 1,
          size: 1.8 + Math.random() * 2.2,
          color: BURST_COLORS[i % BURST_COLORS.length],
        });
      }
    };

    let raf = 0;
    const drawFrame = (timeMs: number) => {
      ctx.clearRect(0, 0, width, height);

      if (burstQueueRef.current > 0) {
        burstQueueRef.current = 0;
        if (!prefersReducedMotion) {
          spawnBoomBurst();
        }
      }

      if (!prefersReducedMotion) {
        for (const s of stars) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.x < -16) s.x = width + 16;
          if (s.x > width + 16) s.x = -16;
          if (s.y < -16) s.y = height + 16;
          if (s.y > height + 16) s.y = -16;
        }
      }

      // Faint curved telemetry arcs between closer nodes
      const maxLinkDist = 185;
      for (let i = 0; i < telemetryNodes.length; i += 1) {
        const a = telemetryNodes[i];
        for (let j = i + 1; j < telemetryNodes.length; j += 1) {
          const b = telemetryNodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxLinkDist) {
            const alpha = (1 - dist / maxLinkDist) * 0.14;
            const pulse = 0.65 + 0.35 * Math.sin(timeMs * 0.0014 + a.phase);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.quadraticCurveTo(
              (a.x + b.x) * 0.5,
              (a.y + b.y) * 0.5 - dist * 0.16,
              b.x,
              b.y
            );
            ctx.strokeStyle =
              (i + j) % 3 === 0
                ? `rgba(124, 58, 237, ${(alpha * pulse).toFixed(3)})`
                : `rgba(0, 216, 255, ${(alpha * pulse).toFixed(3)})`;
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        }
      }

      // Stars & drifting depth particles
      for (const s of stars) {
        const twinkle = 0.55 + 0.45 * Math.sin(timeMs * 0.0018 + s.phase);
        if (s.depth >= 0.68) {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius * 3.1, 0, Math.PI * 2);
          ctx.fillStyle = `${s.color}16`;
          ctx.fill();
        }
        ctx.globalAlpha = s.depth >= 0.68 ? 0.58 * twinkle + 0.25 : 0.28 * twinkle + 0.1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // BOOM radial particle burst
      for (let i = bursts.length - 1; i >= 0; i -= 1) {
        const p = bursts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.95;
        p.vy *= 0.95;
        p.life -= 0.019;
        if (p.life <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.8, 0, Math.PI * 2);
        ctx.fillStyle = `${p.color}28`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + p.life * 0.6), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!prefersReducedMotion) {
        raf = requestAnimationFrame(drawFrame);
      }
    };

    if (prefersReducedMotion) {
      drawFrame(0);
    } else {
      raf = requestAnimationFrame(drawFrame);
    }

    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Deep Space Radial Atmospheric Glow */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 72% 52% at 50% 42%, rgba(30,107,255,0.22), rgba(124,58,237,0.11) 42%, transparent 74%)',
        }}
      />

      {/* Receding CSS 3D Drifting Neon Horizon Grid */}
      <div
        className="absolute inset-x-[-24%] bottom-[-20%] h-[54vh] opacity-42"
        style={{
          perspective: '820px',
          maskImage: 'linear-gradient(to top, rgba(0,0,0,0.9) 10%, transparent 90%)',
          WebkitMaskImage:
            'linear-gradient(to top, rgba(0,0,0,0.9) 10%, transparent 90%)',
        }}
      >
        <div
          className="w-full h-full nexus-3d-grid-floor"
          style={{
            transform: 'rotateX(70deg)',
            transformOrigin: 'center bottom',
            backgroundImage:
              'linear-gradient(to right, rgba(0,216,255,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,107,255,0.24) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      </div>

      {/* Depth-Layered Stars, Telemetry Arcs & BOOM Burst Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
});
