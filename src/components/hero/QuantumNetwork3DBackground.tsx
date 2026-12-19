import { memo, useEffect, useRef } from 'react';

interface ParticleNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  phase: number;
}

const NODE_COLORS = ['#1E6BFF', '#00D8FF', '#7C3AED', '#00E58F'];

export const QuantumNetwork3DBackground = memo(function QuantumNetwork3DBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

    const count = Math.min(34, Math.max(18, Math.floor(width / 55)));
    const nodes: ParticleNode[] = Array.from({ length: count }, (_, i) => ({
      x: ((i * 137.5) % 100) * (width / 100),
      y: ((i * 73.1) % 100) * (height / 100),
      vx: (((i % 5) - 2) * 0.14) || 0.12,
      vy: ((((i + 2) % 5) - 2) * 0.12) || -0.1,
      radius: 1.6 + (i % 3) * 0.7,
      color: NODE_COLORS[i % NODE_COLORS.length],
      phase: i * 0.6,
    }));

    let raf = 0;
    const drawFrame = (timeMs: number) => {
      ctx.clearRect(0, 0, width, height);

      // Update positions if motion allowed
      if (!prefersReducedMotion) {
        for (const n of nodes) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -20) n.x = width + 20;
          if (n.x > width + 20) n.x = -20;
          if (n.y < -20) n.y = height + 20;
          if (n.y > height + 20) n.y = -20;
        }
      }

      // Draw pulsing connection arcs
      const maxLinkDist = 175;
      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxLinkDist) {
            const alpha = (1 - dist / maxLinkDist) * 0.22;
            const pulse = 0.65 + 0.35 * Math.sin(timeMs * 0.0016 + a.phase);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.quadraticCurveTo(
              (a.x + b.x) * 0.5,
              (a.y + b.y) * 0.5 - dist * 0.12,
              b.x,
              b.y
            );
            ctx.strokeStyle = `rgba(0, 216, 255, ${(alpha * pulse).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      // Draw glowing nodes & floating particles
      for (const n of nodes) {
        const glowPulse = 0.7 + 0.3 * Math.sin(timeMs * 0.002 + n.phase);
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius * 3.2, 0, Math.PI * 2);
        ctx.fillStyle = `${n.color}18`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius * glowPulse, 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.fill();
      }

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
      {/* Subtle Radial Midnight Glow */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 55% at 50% 18%, rgba(30,107,255,0.18), rgba(124,58,237,0.09) 45%, transparent 75%)',
        }}
      />

      {/* Receding CSS 3D Drifting Neon Grid Floor */}
      <div
        className="absolute inset-x-[-20%] bottom-[-18%] h-[58vh] opacity-50"
        style={{
          perspective: '820px',
          maskImage: 'linear-gradient(to top, rgba(0,0,0,0.9) 15%, transparent 92%)',
          WebkitMaskImage:
            'linear-gradient(to top, rgba(0,0,0,0.9) 15%, transparent 92%)',
        }}
      >
        <div
          className="w-full h-full nexus-3d-grid-floor"
          style={{
            transform: 'rotateX(68deg)',
            transformOrigin: 'center bottom',
            backgroundImage:
              'linear-gradient(to right, rgba(0,216,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,107,255,0.24) 1px, transparent 1px)',
            backgroundSize: '46px 46px',
          }}
        />
      </div>

      {/* Flowing Glowing Nodes & Connection Arcs Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
});
