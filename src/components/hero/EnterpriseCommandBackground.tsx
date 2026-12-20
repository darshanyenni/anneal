import { memo, useEffect, useRef } from 'react';

interface CorridorNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  phase: number;
}

const COLORS = ['#3B82F6', '#38BDF8', '#8B5CF6', '#10B981'];

export const EnterpriseCommandBackground = memo(
  function EnterpriseCommandBackground() {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
      const host = hostRef.current;
      const canvas = canvasRef.current;
      if (!host || !canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let width = host.clientWidth || window.innerWidth;
      let height = host.clientHeight || window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);

      const resize = () => {
        width = Math.max(1, host.clientWidth || window.innerWidth);
        height = Math.max(1, host.clientHeight || window.innerHeight);
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      // Low-density architectural corridor nodes
      const count = Math.min(28, Math.max(14, Math.floor(width / 62)));
      const nodes: CorridorNode[] = Array.from({ length: count }, (_, i) => ({
        x: ((i * 137.5) % 100) * (width / 100),
        y: ((i * 71.3) % 100) * (height / 100),
        vx: (((i % 5) - 2) * 0.08) || 0.06,
        vy: ((((i + 2) % 5) - 2) * 0.065) || -0.05,
        r: 1.4 + (i % 3) * 0.5,
        color: COLORS[i % COLORS.length],
        phase: i * 0.65,
      }));

      let raf = 0;
      const draw = (ts: number) => {
        ctx.clearRect(0, 0, width, height);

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

        // Subtle curved network arcs
        const maxDist = 200;
        for (let i = 0; i < nodes.length; i += 1) {
          const a = nodes[i];
          for (let j = i + 1; j < nodes.length; j += 1) {
            const b = nodes[j];
            const dist = Math.hypot(b.x - a.x, b.y - a.y);
            if (dist < maxDist) {
              const alpha = (1 - dist / maxDist) * 0.14;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.quadraticCurveTo(
                (a.x + b.x) * 0.5,
                (a.y + b.y) * 0.5 - dist * 0.14,
                b.x,
                b.y
              );
              ctx.strokeStyle =
                (i + j) % 3 === 0
                  ? `rgba(139, 92, 246, ${alpha.toFixed(3)})`
                  : `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
              ctx.lineWidth = 0.85;
              ctx.stroke();
            }
          }
        }

        // Subtle corridor nodes
        for (const n of nodes) {
          const pulse = 0.65 + 0.35 * Math.sin(ts * 0.0014 + n.phase);
          ctx.globalAlpha = 0.45 * pulse + 0.15;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
          ctx.fillStyle = n.color;
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (!prefersReducedMotion) {
          raf = requestAnimationFrame(draw);
        }
      };

      if (prefersReducedMotion) draw(0);
      else raf = requestAnimationFrame(draw);

      return () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
      };
    }, []);

    return (
      <div
        ref={hostRef}
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        aria-hidden="true"
        style={{
          background:
            'linear-gradient(180deg, #060D1C 0%, #091326 55%, #0B1528 100%)',
        }}
      >
        {/* Soft Layered Depth Lighting */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 68% 44% at 50% 10%, rgba(59,130,246,0.14), transparent 68%), radial-gradient(ellipse 52% 38% at 18% 72%, rgba(139,92,246,0.1), transparent 70%), radial-gradient(ellipse 46% 36% at 84% 70%, rgba(16,185,129,0.08), transparent 70%)',
          }}
        />

        {/* Calm Receding CSS 3D Perspective Grid Plane */}
        <div
          className="absolute inset-x-[-20%] bottom-[-18%] h-[50vh] opacity-32"
          style={{
            perspective: '920px',
            maskImage:
              'linear-gradient(to top, rgba(0,0,0,0.9) 12%, transparent 92%)',
            WebkitMaskImage:
              'linear-gradient(to top, rgba(0,0,0,0.9) 12%, transparent 92%)',
          }}
        >
          <div
            className="w-full h-full nexus-3d-grid-floor"
            style={{
              transform: 'rotateX(69deg)',
              transformOrigin: 'center bottom',
              backgroundImage:
                'linear-gradient(to right, rgba(56,189,248,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(59,130,246,0.2) 1px, transparent 1px)',
              backgroundSize: '46px 46px',
            }}
          />
        </div>

        {/* Low-Density Drifting Corridor Nodes & Curved Arcs */}
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      </div>
    );
  }
);
