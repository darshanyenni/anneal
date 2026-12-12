import {
  lerpColorRgb,
  type CanvasTheme,
  type ViewportMapper,
} from '@/components/canvas/canvasUtils';
import type {
  ScenarioGraph,
  SchedulingSolution,
} from '@/types/simulation';

function drawDockDoorGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x - 6, y - 5, 12, 10);
  ctx.beginPath();
  ctx.moveTo(x - 3.5, y + 5);
  ctx.lineTo(x - 3.5, y - 1);
  ctx.lineTo(x + 3.5, y - 1);
  ctx.lineTo(x + 3.5, y + 5);
  ctx.moveTo(x - 3.5, y + 2);
  ctx.lineTo(x + 3.5, y + 2);
  ctx.stroke();
  ctx.restore();
}

function drawMiniTruckGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(x, y - 3.5, 7, 5);
  ctx.fillRect(x + 7.5, y - 2, 3.5, 3.5);
  ctx.beginPath();
  ctx.arc(x + 2, y + 2.5, 1.3, 0, Math.PI * 2);
  ctx.arc(x + 8.5, y + 2.5, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function renderSchedulingResonance(
  ctx: CanvasRenderingContext2D,
  mode: 'classical' | 'quantum',
  graph: ScenarioGraph,
  solution: SchedulingSolution,
  width: number,
  height: number,
  mapper: ViewportMapper,
  convergeBlend: number,
  theme: CanvasTheme,
  options?: {
    showBifurcationStrip?: boolean;
  }
) {
  const showStrip = options?.showBifurcationStrip ?? true;
  const docks = graph.docks;
  const dockCount = Math.max(1, docks.length);
  const padL = mapper.frameX + 64;
  const padR = width - (width < 520 ? 14 : 30);
  const padT = mapper.frameY + 14;
  const availH = height - padT - mapper.bottomMargin;
  const splitY = showStrip ? padT + availH * 0.72 : height - mapper.bottomMargin;
  const ganttW = Math.max(120, padR - padL);
  const ganttH = Math.max(80, splitY - padT - (showStrip ? 10 : 0));

  // Inner matrix background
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

  // Dock horizontal lanes with DockDoorIcon glyph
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
    drawDockDoorGlyph(ctx, padL - 52, ly + laneH / 2, theme.inkMuted);
    ctx.fillStyle = theme.inkSecondary;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(docks[d]?.label ?? `D-${d + 1}`, padL - 6, ly + laneH / 2);
  }

  // Render Gantt Shipment Blocks with Conflict (#E45B62), Warning (#D97706), and Quantum (#3984F6 -> #36B37E)
  const blockH = Math.max(10, laneH * 0.66);
  const conflictFreeBlend = solution.dockConflicts === 0 ? convergeBlend : 0;
  const quantumStroke = lerpColorRgb(theme.quantumRgb, theme.groundRgb, conflictFreeBlend);
  const quantumFill = lerpColorRgb(
    theme.quantumRgb,
    theme.groundRgb,
    conflictFreeBlend,
    theme.isDark ? 0.22 : 0.14
  );

  for (const b of solution.blocks) {
    if (b.dockId < 0 || b.dockId >= dockCount) continue;
    const x1 = padL + (Math.min(maxSlot, b.startSlot) / maxSlot) * ganttW;
    const x2 = padL + (Math.min(maxSlot, b.endSlot) / maxSlot) * ganttW;
    const bw = Math.max(6, x2 - x1);
    const by = padT + b.dockId * laneH + (laneH - blockH) / 2;

    const isConflict = b.hasConflict;
    const isWarning = !isConflict && b.isTardy;

    let fill = quantumFill;
    let stroke = quantumStroke;

    if (isConflict) {
      fill = 'rgba(228, 91, 98, 0.22)';
      stroke = '#E45B62';
    } else if (isWarning) {
      fill = 'rgba(217, 119, 6, 0.20)';
      stroke = '#D97706';
    } else if (mode === 'classical') {
      fill = theme.isDark ? 'rgba(241, 245, 249, 0.08)' : 'rgba(17, 24, 39, 0.07)';
      stroke = theme.inkSecondary;
    }

    ctx.fillStyle = fill;
    ctx.fillRect(x1, by, bw, blockH);

    if (isConflict) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x1, by, bw, blockH);
      ctx.clip();
      ctx.strokeStyle = '#E45B62';
      ctx.lineWidth = 1;
      for (let off = -blockH; off < bw + blockH; off += 6) {
        ctx.beginPath();
        ctx.moveTo(x1 + off, by + blockH);
        ctx.lineTo(x1 + off + blockH, by);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.strokeStyle = stroke;
    ctx.lineWidth = isConflict ? 1.4 : 1.15;
    ctx.strokeRect(x1, by, bw, blockH);

    // Truck icon + Wave/Vehicle label inside block when wide enough
    if (bw >= 34 && blockH >= 12) {
      drawMiniTruckGlyph(ctx, x1 + 4, by + blockH / 2, stroke);
      if (bw >= 56) {
        ctx.font = '600 8px "JetBrains Mono", monospace';
        ctx.fillStyle = theme.inkPrimary;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`T${b.shipmentId + 1}`, x1 + 18, by + blockH / 2 + 0.5);
      }
    }

    // Conflict warning triangle badge
    if (isConflict && bw >= 14) {
      const wx = x1 + bw - 6;
      const wy = by + 4;
      ctx.fillStyle = '#E45B62';
      ctx.beginPath();
      ctx.moveTo(wx, wy - 3);
      ctx.lineTo(wx + 3.5, wy + 3);
      ctx.lineTo(wx - 3.5, wy + 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (!showStrip) return;

  // Bottom 28%: Collapsible Live bSB Oscillator Phase Strip
  const stripY = splitY + 6;
  const stripH = Math.max(44, height - mapper.bottomMargin - stripY);

  ctx.fillStyle = theme.recessed;
  ctx.fillRect(padL, stripY, ganttW, stripH);
  ctx.strokeStyle = theme.hairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(padL, stripY, ganttW, stripH);

  const midY = stripY + stripH / 2;
  ctx.strokeStyle = theme.isDark
    ? 'rgba(241, 245, 249, 0.18)'
    : 'rgba(17, 24, 39, 0.2)';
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
      ? 'bSB PHASE SPACE · xᵢ ∈ [-1, +1]'
      : 'SIMULATED BIFURCATION PHASE SPACE · xᵢ(t) ∈ [-1, +1]',
    padL + 8,
    stripY + 5
  );

  const spins = solution.oscillatorPositions;
  if (spins.length > 0) {
    const count = Math.min(spins.length, 96);
    const stepX = (ganttW - 16) / Math.max(1, count - 1);
    const maxAmp = Math.max(10, stripH * 0.32);

    for (let i = 0; i < count; i++) {
      const x = padL + 8 + i * stepX;
      const val = Math.max(-1, Math.min(1, spins[i]));
      const y = midY - val * maxAmp;
      const pinColor =
        mode === 'classical'
          ? theme.classical
          : val >= 0
            ? theme.bifurcation
            : theme.quantum;

      ctx.strokeStyle = pinColor;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x, midY);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.fillStyle = pinColor;
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
