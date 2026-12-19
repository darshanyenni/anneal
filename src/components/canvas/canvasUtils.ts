import type { DisruptionEvent } from '@/types/simulation';

export interface CanvasTheme {
  isDark: boolean;
  canvas: string;
  surface: string;
  recessed: string;
  hairline: string;
  waterFill: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  quantum: string;
  quantumRgb: string;
  quantumGlow: string;
  classical: string;
  classicalRgb: string;
  ground: string;
  groundRgb: string;
  groundGlow: string;
  bifurcation: string;
  gridDot: string;
  mapStroke: string;
  mapArterial: string;
}

const LIGHT_CANVAS_THEME: CanvasTheme = {
  isDark: false,
  canvas: '#F4F6F9',
  surface: '#FFFFFF',
  recessed: '#EAEFF5',
  hairline: '#D5DCE6',
  waterFill: '#E5ECF4',
  inkPrimary: '#111827',
  inkSecondary: '#4B5563',
  inkMuted: '#6B7280',
  quantum: '#2563EB',
  quantumRgb: '37, 99, 235',
  quantumGlow: 'transparent',
  classical: '#F97316',
  classicalRgb: '249, 115, 22',
  ground: '#10B981',
  groundRgb: '16, 185, 129',
  groundGlow: 'transparent',
  bifurcation: '#7C3AED',
  gridDot: 'rgba(17, 24, 39, 0.12)',
  mapStroke: 'rgba(17, 24, 39, 0.08)',
  mapArterial: 'rgba(17, 24, 39, 0.05)',
};

const DARK_CANVAS_THEME: CanvasTheme = {
  isDark: true,
  canvas: '#04081A',
  surface: '#0B1434',
  recessed: '#0F1D48',
  hairline: 'rgba(56, 189, 248, 0.25)',
  waterFill: '#07102E',
  inkPrimary: '#F8FAFC',
  inkSecondary: '#A5B4CE',
  inkMuted: '#64748B',
  quantum: '#1E6BFF',
  quantumRgb: '30, 107, 255',
  quantumGlow: 'rgba(0, 216, 255, 0.22)',
  classical: '#FF8C1A',
  classicalRgb: '255, 140, 26',
  ground: '#00E58F',
  groundRgb: '0, 229, 143',
  groundGlow: 'rgba(0, 229, 143, 0.20)',
  bifurcation: '#7C3AED',
  gridDot: 'rgba(56, 189, 248, 0.16)',
  mapStroke: 'rgba(56, 189, 248, 0.13)',
  mapArterial: 'rgba(148, 163, 184, 0.08)',
};

export function getCanvasTheme(isDark: boolean): CanvasTheme {
  return isDark ? DARK_CANVAS_THEME : LIGHT_CANVAS_THEME;
}

export function lerpColorRgb(
  rgbA: string,
  rgbB: string,
  t: number,
  alpha = 1
): string {
  const a = rgbA.split(',').map((n) => Number(n.trim()));
  const b = rgbB.split(',').map((n) => Number(n.trim()));
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  return alpha < 1 ? `rgba(${r}, ${g}, ${bl}, ${alpha})` : `rgb(${r}, ${g}, ${bl})`;
}

export interface ViewportMapper {
  pad: number;
  topMargin: number;
  bottomMargin: number;
  frameX: number;
  frameY: number;
  frameW: number;
  frameH: number;
  fitSize: number;
  offsetX: number;
  offsetY: number;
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

/**
 * Aspect-preserving centered coordinate projection with a reserved top HUD lane
 * so top regime pills never collide with 0.0..1.0 axis ruler ticks.
 */
export function createViewportMapper(
  width: number,
  height: number,
  topInset = 24,
  bottomInset = 24,
  zoom = 1,
  panX = 0,
  panY = 0
): ViewportMapper {
  const isCompact = width < 520;
  const pad = isCompact ? 34 : 44;
  const rightPad = isCompact ? 16 : 36;
  const topMargin = topInset;
  const bottomMargin = bottomInset;

  const frameX = pad;
  const frameY = topMargin;
  const frameW = Math.max(100, width - pad - rightPad);
  const frameH = Math.max(100, height - topMargin - bottomMargin);

  const fitSize = Math.min(frameW, frameH);
  const offsetX = frameX + (frameW - fitSize) / 2;
  const offsetY = frameY + (frameH - fitSize) / 2;
  const cx = offsetX + fitSize / 2;
  const cy = offsetY + fitSize / 2;
  const z = Math.max(0.5, zoom);

  return {
    pad,
    topMargin,
    bottomMargin,
    frameX,
    frameY,
    frameW,
    frameH,
    fitSize,
    offsetX,
    offsetY,
    plotW: fitSize,
    plotH: fitSize,
    toPxX: (wx: number) => cx + (wx - 0.5) * fitSize * z + panX,
    toPxY: (wy: number) => cy + (wy - 0.5) * fitSize * z + panY,
    toWorldX: (px: number) => 0.5 + (px - cx - panX) / (fitSize * z),
    toWorldY: (py: number) => 0.5 + (py - cy - panY) / (fitSize * z),
  };
}

export function drawDraftingGridAndRulers(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  mapper: ViewportMapper,
  theme: CanvasTheme,
  showRulers = true
) {
  ctx.fillStyle = theme.canvas;
  ctx.fillRect(0, 0, width, height);

  if (!showRulers) {
    // Subtle 24px engineering dot grid across full stage for Gantt/Oscillator view
    ctx.fillStyle = theme.gridDot;
    const step = 24;
    for (let x = 24; x <= width - 24; x += step) {
      for (let y = mapper.frameY; y <= height - mapper.bottomMargin; y += step) {
        ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
      }
    }
    return;
  }

  // Subtle 24px engineering dot grid across the drafting area
  ctx.fillStyle = theme.gridDot;
  const step = 24;
  for (let x = mapper.offsetX; x <= mapper.offsetX + mapper.fitSize; x += step) {
    for (let y = mapper.offsetY; y <= mapper.offsetY + mapper.fitSize; y += step) {
      ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
    }
  }

  // Outer blueprint frame aligned to centered aspect-preserving projection
  ctx.strokeStyle = theme.hairline;
  ctx.lineWidth = 1;
  ctx.strokeRect(mapper.offsetX, mapper.offsetY, mapper.fitSize, mapper.fitSize);

  // Architectural axis ruler ticks (0.0 — 1.0) along top & left edges
  ctx.font = '500 9px "JetBrains Mono", monospace';
  ctx.fillStyle = theme.inkMuted;
  ctx.strokeStyle = theme.hairline;

  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = mapper.toPxX(t);
    const y = mapper.toPxY(t);
    const label = t.toFixed(1);

    // Top ticks (inside reserved top HUD clearance below 42px lane)
    ctx.beginPath();
    ctx.moveTo(x, mapper.offsetY);
    ctx.lineTo(x, mapper.offsetY - (i % 2 === 0 ? 5 : 2.5));
    ctx.stroke();
    if (i % 2 === 0) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, x, mapper.offsetY - 7);
    }

    // Left ticks
    ctx.beginPath();
    ctx.moveTo(mapper.offsetX, y);
    ctx.lineTo(mapper.offsetX - (i % 2 === 0 ? 5 : 2.5), y);
    ctx.stroke();
    if (i % 2 === 0) {
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, mapper.offsetX - 7, y);
    }
  }
}

export function drawScenarioBackdrop(
  ctx: CanvasRenderingContext2D,
  scenarioId: string,
  mapper: ViewportMapper,
  theme: CanvasTheme
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(mapper.offsetX, mapper.offsetY, mapper.fitSize, mapper.fitSize);
  ctx.clip();

  const x = mapper.toPxX;
  const y = mapper.toPxY;

  ctx.strokeStyle = theme.mapStroke;
  ctx.fillStyle = theme.waterFill;
  ctx.lineWidth = 1;

  if (scenarioId === 'deccan-monsoon') {
    // Bay of Bengal shoreline along the South-East coast + AP coastal arterial corridor
    ctx.beginPath();
    ctx.moveTo(x(1), y(0.16));
    ctx.bezierCurveTo(x(0.84), y(0.38), x(0.68), y(0.66), x(0.46), y(1));
    ctx.lineTo(x(1), y(1));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.setLineDash([4, 4]);
    for (let k = 0; k < 2; k++) {
      const off = 0.04 * (k + 1);
      ctx.beginPath();
      ctx.moveTo(x(0.86 - off), y(0.14));
      ctx.quadraticCurveTo(x(0.64 - off), y(0.48), x(0.36 - off), y(0.92));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = theme.mapArterial;
    ctx.beginPath();
    ctx.moveTo(x(0.87), y(0.14));
    ctx.lineTo(x(0.73), y(0.38));
    ctx.lineTo(x(0.49), y(0.69));
    ctx.lineTo(x(0.13), y(0.88));
    ctx.moveTo(x(0.73), y(0.38));
    ctx.lineTo(x(0.44), y(0.24));
    ctx.stroke();
  } else if (scenarioId === 'rotterdam-ruhr') {
    ctx.beginPath();
    ctx.moveTo(x(0), y(0.15));
    ctx.quadraticCurveTo(x(0.16), y(0.48), x(0.08), y(0.85));
    ctx.lineTo(x(0), y(0.85));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = theme.mapArterial;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x(0.12), y(0.52));
    ctx.bezierCurveTo(x(0.38), y(0.42), x(0.56), y(0.58), x(0.92), y(0.56));
    ctx.moveTo(x(0.35), y(0.46));
    ctx.quadraticCurveTo(x(0.58), y(0.35), x(0.88), y(0.38));
    ctx.stroke();
  } else if (scenarioId === 'tokyo-micro') {
    ctx.beginPath();
    ctx.rect(x(0.48), y(0.52), x(0.64) - x(0.48), y(0.72) - y(0.52));
    ctx.fill();
    ctx.stroke();

    ctx.setLineDash([5, 5]);
    const cx = x(0.5);
    const cy = y(0.52);
    for (const rNorm of [0.14, 0.26, 0.38]) {
      ctx.beginPath();
      ctx.ellipse(
        cx,
        cy,
        rNorm * mapper.fitSize,
        rNorm * mapper.fitSize,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
  } else {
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
          r * mapper.fitSize,
          r * mapper.fitSize,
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
  timeMs: number,
  theme: CanvasTheme
) {
  if (disruptions.length === 0) return;

  for (const d of disruptions) {
    const px = d.x > 1 ? (d.x / 100) * width : mapper.toPxX(d.x);
    const py = d.y > 1 ? (d.y / 100) * height : mapper.toPxY(d.y);
    const radPx = (d.radius ?? 0.14) * mapper.fitSize;

    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, radPx, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(228, 91, 98, 0.12)';
    ctx.fill();
    ctx.clip();

    ctx.strokeStyle = 'rgba(228, 91, 98, 0.28)';
    ctx.lineWidth = 1;
    const spacing = 10;
    for (let offset = -radPx * 2; offset < radPx * 2; offset += spacing) {
      ctx.beginPath();
      ctx.moveTo(px + offset - radPx, py - radPx);
      ctx.lineTo(px + offset + radPx, py + radPx);
      ctx.stroke();
    }
    ctx.restore();

    const pulse = 1 + Math.sin(timeMs * 0.005) * 0.04;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, radPx * pulse, 0, Math.PI * 2);
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Red Disruption warning triangle
    ctx.setLineDash([]);
    ctx.fillStyle = '#EF4444';
    ctx.strokeStyle = theme.surface;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px, py - 8);
    ctx.lineTo(px + 8, py + 6);
    ctx.lineTo(px - 8, py + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', px, py + 1.5);

    ctx.font = '600 9px "JetBrains Mono", monospace';
    const textW = ctx.measureText(d.label).width + 10;
    ctx.fillStyle = theme.surface;
    ctx.fillRect(px - textW / 2, py + 10, textW, 15);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px - textW / 2, py + 10, textW, 15);
    ctx.fillStyle = '#EF4444';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(d.label, px, py + 17.5);
    ctx.restore();
  }
}
