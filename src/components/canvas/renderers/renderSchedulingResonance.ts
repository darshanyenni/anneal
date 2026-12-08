import { COLORS, type ViewportMapper } from '@/components/canvas/canvasUtils';
import type {
  ScenarioGraph,
  SchedulingSolution,
  SimulationStatus,
} from '@/types/simulation';

export function renderSchedulingResonance(
  ctx: CanvasRenderingContext2D,
  mode: 'classical' | 'quantum',
  graph: ScenarioGraph,
  solution: SchedulingSolution,
  width: number,
  height: number,
  mapper: ViewportMapper,
  status: SimulationStatus
) {
  const docks = graph.docks;
  const dockCount = Math.max(1, docks.length);
  const padL = mapper.pad + 46;
  const padR = width - mapper.pad;
  const padT = mapper.pad + 18;
  const splitY = padT + (height - padT - mapper.pad) * 0.72;
  const ganttW = Math.max(120, padR - padL);
  const ganttH = Math.max(80, splitY - padT - 10);

  // Clear inner matrix background cleanly
  ctx.fillStyle = COLORS.surface;
  ctx.fillRect(padL, padT, ganttW, ganttH);
  ctx.strokeStyle = COLORS.hairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(padL, padT, ganttW, ganttH);

  // Time axis (00h .. 24h)
  const maxSlot = 24;
  ctx.font = '500 9px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  for (let h = 0; h <= maxSlot; h += 4) {
    const tx = padL + (h / maxSlot) * ganttW;
    ctx.strokeStyle = 'rgba(216, 212, 201, 0.55)';
    ctx.beginPath();
    ctx.moveTo(tx, padT);
    ctx.lineTo(tx, padT + ganttH);
    ctx.stroke();

    ctx.fillStyle = COLORS.inkMuted;
    ctx.fillText(`${String(h).padStart(2, '0')}h`, tx, padT - 4);
  }

  // Dock horizontal lanes
  const laneH = ganttH / dockCount;
  for (let d = 0; d < dockCount; d++) {
    const ly = padT + d * laneH;
    if (d > 0) {
      ctx.strokeStyle = 'rgba(216, 212, 201, 0.65)';
      ctx.beginPath();
      ctx.moveTo(padL, ly);
      ctx.lineTo(padR, ly);
      ctx.stroke();
    }
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(docks[d]?.label ?? `D-${d + 1}`, padL - 6, ly + laneH / 2);
  }

  // Render Gantt Shipment Blocks
  const blockH = Math.max(6, laneH * 0.62);
  const quantumColor =
    status === 'converged' && solution.dockConflicts === 0
      ? COLORS.ground
      : COLORS.quantum;

  for (const b of solution.blocks) {
    if (b.dockId < 0 || b.dockId >= dockCount) continue;
    const x1 = padL + (Math.min(maxSlot, b.startSlot) / maxSlot) * ganttW;
    const x2 = padL + (Math.min(maxSlot, b.endSlot) / maxSlot) * ganttW;
    const bw = Math.max(4, x2 - x1);
    const by = padT + b.dockId * laneH + (laneH - blockH) / 2;

    if (mode === 'classical') {
      ctx.fillStyle = b.hasConflict
        ? 'rgba(255, 59, 0, 0.22)'
        : 'rgba(17, 19, 21, 0.09)';
      ctx.fillRect(x1, by, bw, blockH);

      // Diagonal Vermilion warning stripes on conflict blocks
      if (b.hasConflict) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x1, by, bw, blockH);
        ctx.clip();
        ctx.strokeStyle = COLORS.classical;
        ctx.lineWidth = 1;
        for (let off = -blockH; off < bw + blockH; off += 5) {
          ctx.beginPath();
          ctx.moveTo(x1 + off, by + blockH);
          ctx.lineTo(x1 + off + blockH, by);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.strokeStyle = b.hasConflict || b.isTardy ? COLORS.classical : COLORS.inkSecondary;
      ctx.lineWidth = 1.1;
      ctx.strokeRect(x1, by, bw, blockH);

      // Red overhang marker for tardy shipments
      if (b.isTardy) {
        ctx.fillStyle = COLORS.classical;
        ctx.fillRect(x1 + bw - 3, by - 2, 3, blockH + 4);
      }
    } else {
      ctx.fillStyle =
        status === 'converged' && solution.dockConflicts === 0
          ? 'rgba(0, 153, 101, 0.18)'
          : 'rgba(0, 71, 255, 0.16)';
      ctx.fillRect(x1, by, bw, blockH);
      ctx.strokeStyle = quantumColor;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(x1, by, bw, blockH);
    }
  }

  // Bottom 28%: Live bSB Oscillator Phase Strip
  const stripY = splitY + 6;
  const stripH = Math.max(44, height - mapper.pad - stripY);

  ctx.fillStyle = COLORS.recessed;
  ctx.fillRect(padL, stripY, ganttW, stripH);
  ctx.strokeStyle = COLORS.hairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(padL, stripY, ganttW, stripH);

  // Strip Label & Zero Center-line
  const midY = stripY + stripH / 2;
  ctx.strokeStyle = 'rgba(17, 19, 21, 0.2)';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(padL, midY);
  ctx.lineTo(padR, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '600 9px "JetBrains Mono", monospace';
  ctx.fillStyle = COLORS.inkSecondary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    'SIMULATED BIFURCATION PHASE SPACE · xᵢ(t) ∈ [-1, +1]',
    padL + 6,
    stripY + 4
  );

  // Plot oscillator pins
  const osc = solution.oscillatorPositions;
  if (osc.length > 0) {
    const stepX = ganttW / Math.max(1, osc.length);
    const ampH = stripH * 0.38;
    for (let i = 0; i < osc.length; i++) {
      const val = mode === 'classical' ? 0 : Math.max(-1, Math.min(1, osc[i]));
      const px = padL + (i + 0.5) * stepX;
      const py = midY - val * ampH;

      ctx.strokeStyle = val >= 0 ? COLORS.bifurcation : COLORS.quantum;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, midY);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = val >= 0 ? COLORS.bifurcation : COLORS.quantum;
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
