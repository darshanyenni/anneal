import { useEffect, useRef, useState } from 'react';
import { getCanvasTheme, setupHiDpiCanvas } from '@/components/canvas/canvasUtils';
import { annealWorkerClient } from '@/engine/workerClient';
import { useThemeStore } from '@/hooks/useTheme';
import { useSimulationStore } from '@/store/useSimulationStore';
import { cn } from '@/lib/utils';

type ScopeMode = 'barrier' | 'curve';

export function TunnelingOscilloscope({
  fullWidth = false,
}: {
  fullWidth?: boolean;
}) {
  const [mode, setMode] = useState<ScopeMode>('barrier');
  const [deltaTag, setDeltaTag] = useState<string>('ΔH 0.0%');
  const [gammaTag, setGammaTag] = useState<string>('Γ 2.40');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef<ScopeMode>(mode);
  modeRef.current = mode;

  useEffect(() => {
    const unsub = annealWorkerClient.subscribe((snap) => {
      setDeltaTag(`ΔH -${snap.energyReductionPct.toFixed(1)}%`);
    });
    return unsub;
  }, []);

  useEffect(() => {
    let rafId = 0;

    const renderScope = (timeMs: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const width = 286;
          const height = 52;
          setupHiDpiCanvas(canvas, ctx, width, height);

          const isDark = useThemeStore.getState().theme === 'dark';
          const theme = getCanvasTheme(isDark);
          const snap = annealWorkerClient.getLatestSnapshot();
          const { params, status } = useSimulationStore.getState();
          const gammaText = `Γ ${params.gamma.toFixed(2)}`;
          setGammaTag((prev) => (prev === gammaText ? prev : gammaText));

          // Background & micro-grid
          ctx.fillStyle = theme.recessed;
          ctx.fillRect(0, 0, width, height);

          ctx.strokeStyle = theme.hairline;
          ctx.lineWidth = 0.75;
          for (const gy of [14, 28, 42]) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(width, gy);
            ctx.stroke();
          }
          for (const gx of [71, 143, 215]) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, height);
            ctx.stroke();
          }

          if (modeRef.current === 'barrier') {
            const barrierScale = snap?.oscilloscope.barrierHeight ?? 0.85;
            const quantumPosNorm = snap?.oscilloscope.quantumStatePos ?? 0.25;
            const isConverged = status === 'converged';
            const isTunneling =
              status === 'annealing' ||
              (snap !== null && snap.quantumEnergy < snap.classicalEnergy);

            const vAt = (u: number) => {
              return Math.pow(u * u - 0.68, 2) * (1.2 + barrierScale * 0.9) - 0.24 * u;
            };

            ctx.beginPath();
            for (let px = 4; px <= width - 4; px += 2) {
              const u = ((px - 4) / (width - 8)) * 2.4 - 1.2;
              const v = vAt(u);
              const py = height - 8 - Math.min(1.3, Math.max(-0.3, v)) * 28;
              if (px === 4) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = theme.inkPrimary;
            ctx.lineWidth = 1.4;
            ctx.stroke();

            // Left local minimum (Classical)
            const leftX = 4 + 0.22 * (width - 8);
            const leftBaseY = height - 8 - vAt(-0.68) * 28;
            const bounce = Math.sin(timeMs * 0.008) * 2.2;
            ctx.fillStyle = theme.classical;
            ctx.beginPath();
            ctx.arc(leftX + bounce * 0.6, leftBaseY - 3, 2.8, 0, Math.PI * 2);
            ctx.fill();

            // Right global minimum (Quantum)
            const rightX = 4 + 0.78 * (width - 8);
            const rightBaseY = height - 8 - vAt(0.72) * 28;

            if (isTunneling) {
              ctx.save();
              ctx.setLineDash([3, 3]);
              ctx.lineDashOffset = -(timeMs * 0.025) % 12;
              ctx.strokeStyle = isConverged ? theme.ground : theme.quantum;
              ctx.lineWidth = 1.35;
              ctx.beginPath();
              ctx.moveTo(leftX, leftBaseY - 4);
              ctx.quadraticCurveTo(width / 2, leftBaseY - 9, rightX, rightBaseY - 4);
              ctx.stroke();
              ctx.restore();
            }

            const packetCenterX = 4 + quantumPosNorm * (width - 8);
            const packetU = quantumPosNorm * 2.4 - 1.2;
            const packetBaseY = height - 8 - vAt(packetU) * 28;
            const sigmaPx = 7 + (params.gamma / 4.0) * 18;
            const packetColor = isConverged ? theme.ground : theme.quantum;
            const packetRgb = isConverged ? theme.groundRgb : theme.quantumRgb;

            ctx.save();
            if (theme.isDark) {
              ctx.shadowColor = isConverged ? theme.groundGlow : theme.quantumGlow;
              ctx.shadowBlur = 7;
            }
            ctx.beginPath();
            for (let dx = -36; dx <= 36; dx += 2) {
              const gx = packetCenterX + dx;
              const gauss = Math.exp(-(dx * dx) / (2 * sigmaPx * sigmaPx));
              const gy = packetBaseY - 2 - gauss * 14;
              if (dx === -36) ctx.moveTo(gx, gy);
              else ctx.lineTo(gx, gy);
            }
            ctx.strokeStyle = packetColor;
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.fillStyle = `rgba(${packetRgb}, 0.24)`;
            ctx.lineTo(packetCenterX + 36, packetBaseY - 2);
            ctx.lineTo(packetCenterX - 36, packetBaseY - 2);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          } else {
            const hist = snap?.oscilloscope.history ?? [];
            if (hist.length >= 2) {
              let minE = Infinity;
              let maxE = -Infinity;
              for (const pt of hist) {
                if (pt.classicalE < minE) minE = pt.classicalE;
                if (pt.quantumE < minE) minE = pt.quantumE;
                if (pt.classicalE > maxE) maxE = pt.classicalE;
                if (pt.quantumE > maxE) maxE = pt.quantumE;
              }
              const span = Math.max(1, maxE - minE);
              const toY = (e: number) =>
                height - 6 - ((e - minE) / span) * (height - 12);

              ctx.save();
              ctx.setLineDash([4, 3]);
              ctx.strokeStyle = theme.classical;
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              hist.forEach((pt, idx) => {
                const x = (idx / (hist.length - 1)) * (width - 8) + 4;
                const y = toY(pt.classicalE);
                if (idx === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              });
              ctx.stroke();
              ctx.restore();

              ctx.save();
              if (theme.isDark) {
                ctx.shadowColor =
                  status === 'converged' ? theme.groundGlow : theme.quantumGlow;
                ctx.shadowBlur = 6;
              }
              ctx.strokeStyle =
                status === 'converged' ? theme.ground : theme.quantum;
              ctx.lineWidth = 1.65;
              ctx.beginPath();
              hist.forEach((pt, idx) => {
                const x = (idx / (hist.length - 1)) * (width - 8) + 4;
                const y = toY(pt.quantumE);
                if (idx === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
              });
              ctx.stroke();
              ctx.restore();
            } else {
              ctx.font = '500 9px "JetBrains Mono", monospace';
              ctx.fillStyle = theme.inkMuted;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('IGNITE ANNEAL TO TRACE H(t)', width / 2, height / 2);
            }
          }
        }
      }
      rafId = requestAnimationFrame(renderScope);
    };

    rafId = requestAnimationFrame(renderScope);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      className={cn(
        'flex flex-col justify-between h-[76px] shrink-0 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-1.5 relative overflow-hidden',
        fullWidth ? 'w-full' : 'w-[276px]'
      )}
    >
      <div className="flex items-center justify-between px-0.5 z-10">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[9px] font-semibold tracking-[0.06em] text-[var(--ink-secondary)] uppercase">
            {mode === 'barrier' ? '1D Barrier' : 'H(t) Trace'}
          </span>
          <span className="font-tabular text-[9px] text-[var(--ink-muted)]">
            {gammaTag}
          </span>
          <span className="font-tabular text-[9px] font-semibold text-[var(--accent-ground)]">
            {deltaTag}
          </span>
        </div>

        <div className="inline-flex items-center rounded-[3px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-[1px]">
          <button
            type="button"
            onClick={() => setMode('barrier')}
            className={cn(
              'px-1.5 py-[1px] font-mono text-[8px] font-semibold rounded-[2px] cursor-pointer',
              mode === 'barrier'
                ? 'bg-[var(--bg-recessed)] text-[var(--ink-primary)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            )}
          >
            BARRIER
          </button>
          <button
            type="button"
            onClick={() => setMode('curve')}
            className={cn(
              'px-1.5 py-[1px] font-mono text-[8px] font-semibold rounded-[2px] cursor-pointer',
              mode === 'curve'
                ? 'bg-[var(--bg-recessed)] text-[var(--ink-primary)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            )}
          >
            H(t)
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        className="w-full h-[52px] block rounded-[3px]"
      />
    </div>
  );
}
