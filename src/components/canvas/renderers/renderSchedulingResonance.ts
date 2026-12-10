import {
  lerpColorRgb,
  type CanvasTheme,
  type ViewportMapper,
} from '@/components/canvas/canvasUtils';
import type {
  ScenarioGraph,
  SchedulingSolution,
} from '@/types/simulation';

export function renderSchedulingResonance(
  ctx: CanvasRenderingContext2D,
  mode: 'classical' | 'quantum',
  graph: ScenarioGraph,
  solution: SchedulingSolution,
  width: number,
  height: number,
  mapper: ViewportMapper,
  convergeBlend: number,
  theme: CanvasTheme
) {
  const docks = graph.docks;
  const dockCount = Math.max(1, docks.length);
  const padL = mapper.frameX + 46;
  const padR = width - (width < 520 ? 14 : 30);
  const padT = mapper.frameY + 14;
  const splitY = padT + (height - padT - mapper.bottomMargin) * 0.72;
  const ganttW = Math.max(120, padR - padL);
  const ganttH = Math.max(80, splitY - padT - 10);

  // Clear inner matrix background cleanly
  ctx.fillStyle = theme.surface;
  ctx.fillRect(padL, padT, ganttW, ganttH);
  ctx.strokeStyle = theme.hairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(padL, padT, ganttW, ganttH);

  // Time axis (00h .. 24h)
  const maxSlot = 24;
  ctx.font = '500 9px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  for (let h = 0; h <= maxSlot; h += 4) {
    const tx = padL + (h / maxSlot) * ganttW;
    ctx.strokeStyle = theme.hairline;
    ctx.beginPath();
    ctx.moveTo(tx, padT);
    ctx.lineTo(tx, padT + ganttH);
    ctx.stroke();

    ctx.fillStyle = theme.inkMuted;
    ctx.fillText(`${String(h).padStart(2, '0')}h`, tx, padT - 3);
  }

  // Dock horizontal lanes
  const laneH = ganttH / dockCount;
  for (let d = 0; d < dockCount; d++) {
    const ly = padT + d * laneH;
    if (d > 0) {
      ctx.strokeStyle = theme.hairline;
      ctx.beginPath();
      ctx.moveTo(padL, ly);
      ctx.lineTo(padR, ly);
      ctx.stroke();
    }
    ctx.fillStyle = theme.inkSecondary;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(docks[d]?.label ?? `D-${d + 1}`, padL - 6, ly + laneH / 2);
  }

  // Render Gantt Shipment Blocks
  const blockH = Math.max(6, laneH * 0.62);
  const conflictFreeBlend = solution.dockConflicts === 0 ? convergeBlend : 0;
  const quantumColor = lerpColorRgb(
    theme.quantumRgb,
    theme.groundRgb,
    conflictFreeBlend
  );
  const quantumFill = lerpColorRgb(
    theme.quantumRgb,
    theme.groundRgb,
    conflictFreeBlend,
    theme.isDark ? 0.24 : 0.16
  );

  for (const b of solution.blocks) {
    if (b.dockId < 0 || b.dockId >= dockCount) continue;
    const x1 = padL + (Math.min(maxSlot, b.startSlot) / maxSlot) * ganttW;
    const x2 = padL + (Math.min(maxSlot, b.endSlot) / maxSlot) * ganttW;
    const bw = Math.max(4, x2 - x1);
    const by = padT + b.dockId * laneH + (laneH - blockH) / 2;

    if (mode === 'classical') {
      ctx.fillStyle = b.hasConflict
        ? `rgba(${theme.classicalRgb}, 0.22)`
        : theme.isDark
          ? 'rgba(243, 245, 248, 0.08)'
          : 'rgba(17, 19, 21, 0.09)';
      ctx.fillRect(x1, by, bw, blockH);

      if (b.hasConflict) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x1, by, bw, blockH);
        ctx.clip();
        ctx.strokeStyle = theme.classical;
        ctx.lineWidth = 1;
        for (let off = -blockH; off < bw + blockH; off += 5) {
          ctx.beginPath();
          ctx.moveTo(x1 + off, by + blockH);
          ctx.lineTo(x1 + off + blockH, by);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.strokeStyle =
        b.hasConflict || b.isTardy ? theme.classical : theme.inkSecondary;
      ctx.lineWidth = 1.1;
      ctx.strokeRect(x1, by, bw, blockH);

      if (b.isTardy) {
        ctx.fillStyle = theme.classical;
        ctx.fillRect(x1 + bw - 3, by - 2, 3, blockH + 4);
      }
    } else {
      ctx.save();
      if (theme.isDark) {
        ctx.shadowColor =
          conflictFreeBlend > 0.5 ? theme.groundGlow : theme.quantumGlow;
        ctx.shadowBlur = 6;
      }
      ctx.fillStyle = quantumFill;
      ctx.fillRect(x1, by, bw, blockH);
      ctx.strokeStyle = quantumColor;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(x1, by, bw, blockH);
      ctx.restore();
    }
  }

  // Bottom 28%: Live bSB Oscillator Phase Strip
  const stripY = splitY + 6;
  const stripH = Math.max(44, height - mapper.bottomMargin - stripY);

  ctx.fillStyle = theme.recessed;
  ctx.fillRect(padL, stripY, ganttW, stripH);
  ctx.strokeStyle = theme.hairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(padL, stripY, ganttW, stripH);

  const midY = stripY + stripH / 2;
  ctx.strokeStyle = theme.isDark
    ? 'rgba(243, 245, 248, 0.18)'
    : 'rgba(17, 19, 21, 0.2)';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(padL, midY);
  ctx.lineTo(padR, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '600 9px "JetBrains Mono", monospace';
  ctx.fillStyle = theme.inkSecondary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    width < 480
      ? 'bSB PHASE SPACE · xᵢ(t) ∈ [-1, +1]'
      : 'SIMULATED BIFURCATION PHASE SPACE · xᵢ(t) ∈ [-1, +1]',
    padL + 6,
    stripY + 4
  );

  const osc = solution.oscillatorPositions;
  if (osc.length > 0) {
    const stepX = ganttW / Math.max(1, osc.length);
    const ampH = stripH * 0.38;
    ctx.save();
    if (theme.isDark && mode === 'quantum') {
      ctx.shadowColor = theme.quantumGlow;
      ctx.shadowBlur = 7;
    }
    for (let i = 0; i < osc.length; i++) {
      const val = mode === 'classical' ? 0 : Math.max(-1, Math.min(1, osc[i]));
      const px = padL + (i + 0.5) * stepX;
      const py = midY - val * ampH;
      const pinColor = val >= 0 ? theme.bifurcation : theme.quantum;

      ctx.strokeStyle = pinColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, midY);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = pinColor;
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
