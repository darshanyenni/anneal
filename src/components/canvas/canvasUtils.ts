import type { DisruptionEvent } from '@/types/simulation';

export const COLORS = {
  canvas: '#F4F2EC',
  surface: '#FAF9F5',
  recessed: '#EAE7DF',
  hairline: '#D8D4C9',
  waterFill: '#E6E2D8',
  inkPrimary: '#111315',
  inkSecondary: '#575B62',
  inkMuted: '#8C9099',
  quantum: '#0047FF',
  classical: '#FF3B00',
  ground: '#009965',
  bifurcation: '#7C3AED',
} as const;

export interface ViewportMapper {
  pad: number;
  plotW: number;
  plotH: number;
  toPxX: (wx: number) => number;
  toPxY: (wy: number) => number;
  toWorldX: (px: number) => number;
  toWorldY: (py: number) => number;
}

export function setupHiDpiCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): number {
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const targetW = Math.max(1, Math.floor(width * dpr));
  const targetH = Math.max(1, Math.floor(height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return dpr;
}

export function createViewportMapper(
  width: number,
  height: number,
  pad = 44
): ViewportMapper {
  const plotW = Math.max(100, width - pad * 2);
  const plotH = Math.max(100, height - pad * 2);
  return {
    pad,
    plotW,
    plotH,
    toPxX: (wx: number) => pad + wx * plotW,
    toPxY: (wy: number) => pad + wy * plotH,
    toWorldX: (px: number) => (px - pad) / plotW,
    toWorldY: (py: number) => (py - pad) / plotH,
  };
}

export function drawDraftingGridAndRulers(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  mapper: ViewportMapper
) {
  ctx.fillStyle = COLORS.canvas;
  ctx.fillRect(0, 0, width, height);

  // Subtle 24px engineering dot grid
  ctx.fillStyle = 'rgba(17, 19, 21, 0.14)';
  const step = 24;
  for (let x = mapper.pad; x <= width - mapper.pad; x += step) {
    for (let y = mapper.pad; y <= height - mapper.pad; y += step) {
      ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
    }
  }

  // Outer blueprint frame
  ctx.strokeStyle = COLORS.hairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(mapper.pad, mapper.pad, mapper.plotW, mapper.plotH);

  // Architectural axis ruler ticks (0.0 — 1.0) along top & left edges
  ctx.font = '500 9px "JetBrains Mono", monospace';
  ctx.fillStyle = COLORS.inkMuted;
  ctx.strokeStyle = COLORS.hairline;

  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = mapper.toPxX(t);
    const y = mapper.toPxY(t);
    const label = t.toFixed(1);

    // Top ticks
    ctx.beginPath();
    ctx.moveTo(x, mapper.pad);
    ctx.lineTo(x, mapper.pad - (i % 2 === 0 ? 6 : 3));
    ctx.stroke();
    if (i % 2 === 0) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, x, mapper.pad - 8);
    }

    // Left ticks
    ctx.beginPath();
    ctx.moveTo(mapper.pad, y);
    ctx.lineTo(mapper.pad - (i % 2 === 0 ? 6 : 3), y);
    ctx.stroke();
    if (i % 2 === 0) {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, mapper.pad - 8, y);
    }
  }
}

export function drawScenarioBackdrop(
  ctx: CanvasRenderingContext2D,
  scenarioId: string,
  mapper: ViewportMapper
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(mapper.pad, mapper.pad, mapper.plotW, mapper.plotH);
  ctx.clip();

  const x = mapper.toPxX;
  const y = mapper.toPxY;

  ctx.strokeStyle = 'rgba(17, 19, 21, 0.08)';
  ctx.fillStyle = COLORS.waterFill;
  ctx.lineWidth = 1;

  if (scenarioId === 'deccan-monsoon') {
    // Western Arabian Sea coastline fill
    ctx.beginPath();
    ctx.moveTo(x(0), y(0));
    ctx.lineTo(x(0.14), y(0));
    ctx.bezierCurveTo(x(0.11), y(0.32), x(0.18), y(0.64), x(0.26), y(1));
    ctx.lineTo(x(0), y(1));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sahyadri escarpment contour hatches
    ctx.setLineDash([4, 4]);
    for (let k = 0; k < 3; k++) {
      const off = 0.04 * (k + 1);
      ctx.beginPath();
      ctx.moveTo(x(0.18 + off), y(0.08));
      ctx.quadraticCurveTo(x(0.24 + off), y(0.48), x(0.34 + off), y(0.92));
      ctx.stroke();
    }
    // Arterial corridor guidelines (Mumbai-Pune-Hyd-Blr)
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(17, 19, 21, 0.05)';
    ctx.beginPath();
    ctx.moveTo(x(0.18), y(0.32));
    ctx.lineTo(x(0.32), y(0.42));
    ctx.lineTo(x(0.62), y(0.48));
    ctx.lineTo(x(0.8), y(0.68));
    ctx.moveTo(x(0.32), y(0.42));
    ctx.lineTo(x(0.54), y(0.78));
    ctx.stroke();
  } else if (scenarioId === 'rotterdam-ruhr') {
    // North Sea port basin on west edge
    ctx.beginPath();
    ctx.moveTo(x(0), y(0.15));
    ctx.quadraticCurveTo(x(0.16), y(0.48), x(0.08), y(0.85));
    ctx.lineTo(x(0), y(0.85));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Branching Rhine-Ruhr river corridor curves
    ctx.strokeStyle = 'rgba(17, 19, 21, 0.07)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x(0.12), y(0.52));
    ctx.bezierCurveTo(x(0.38), y(0.42), x(0.56), y(0.58), x(0.92), y(0.56));
    ctx.moveTo(x(0.35), y(0.46));
    ctx.quadraticCurveTo(x(0.58), y(0.35), x(0.88), y(0.38));
    ctx.stroke();
  } else if (scenarioId === 'tokyo-micro') {
    // Tokyo Bay shoreline cutout
    ctx.beginPath();
    ctx.rect(x(0.48), y(0.52), x(0.64) - x(0.48), y(0.72) - y(0.52));
    ctx.fill();
    ctx.stroke();

    // Concentric ring-road blueprint arcs
    ctx.setLineDash([5, 5]);
    const cx = x(0.5);
    const cy = y(0.52);
    for (const rNorm of [0.14, 0.26, 0.38]) {
      ctx.beginPath();
      ctx.ellipse(
        cx,
        cy,
        rNorm * mapper.plotW,
        rNorm * mapper.plotH,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
  } else {
    // Pacific Med-Air Relief: subtle bathymetric contour rings around archipelago clusters
    const islands = [
      [0.2, 0.24],
      [0.78, 0.22],
      [0.24, 0.76],
      [0.74, 0.74],
      [0.52, 0.2],
    ];
    ctx.setLineDash([3, 4]);
    for (const [ix, iy] of islands) {
      for (const r of [0.06, 0.1]) {
        ctx.beginPath();
        ctx.ellipse(
          x(ix),
          y(iy),
          r * mapper.plotW,
          r * mapper.plotH,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

export function drawDisruptions(
  ctx: CanvasRenderingContext2D,
  disruptions: DisruptionEvent[],
  width: number,
  height: number,
  mapper: ViewportMapper,
  timeMs: number
) {
  if (disruptions.length === 0) return;

  for (const d of disruptions) {
    const px = d.x > 1 ? (d.x / 100) * width : mapper.toPxX(d.x);
    const py = d.y > 1 ? (d.y / 100) * height : mapper.toPxY(d.y);
    const radPx = (d.radius ?? 0.14) * Math.min(mapper.plotW, mapper.plotH);

    ctx.save();
    // Clip to hazard circle for diagonal Vermilion hatching
    ctx.beginPath();
    ctx.arc(px, py, radPx, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 59, 0, 0.08)';
    ctx.fill();
    ctx.clip();

    ctx.strokeStyle = 'rgba(255, 59, 0, 0.24)';
    ctx.lineWidth = 1;
    const spacing = 10;
    for (let offset = -radPx * 2; offset < radPx * 2; offset += spacing) {
      ctx.beginPath();
      ctx.moveTo(px + offset - radPx, py - radPx);
      ctx.lineTo(px + offset + radPx, py + radPx);
      ctx.stroke();
    }
    ctx.restore();

    // Dashed hazard perimeter + subtle pulse
    const pulse = 1 + Math.sin(timeMs * 0.005) * 0.04;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, radPx * pulse, 0, Math.PI * 2);
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = COLORS.classical;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Center marker + mono tag
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.surface;
    ctx.strokeStyle = COLORS.classical;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 9px "JetBrains Mono", monospace';
    const textW = ctx.measureText(d.label).width + 10;
    ctx.fillStyle = COLORS.surface;
    ctx.fillRect(px - textW / 2, py + 9, textW, 15);
    ctx.strokeStyle = 'rgba(255, 59, 0, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px - textW / 2, py + 9, textW, 15);
    ctx.fillStyle = COLORS.classical;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(d.label, px, py + 16.5);
    ctx.restore();
  }
}
