import {
  lerpColorRgb,
  type CanvasTheme,
  type ViewportMapper,
} from '@/components/canvas/canvasUtils';
import { isHubDisabled } from '@/engine/scenarios';
import type {
  ScenarioGraph,
  WarehouseSolution,
} from '@/types/simulation';

interface Pt {
  x: number;
  y: number;
}

interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  return (
    a.x < b.x + b.w + 3 &&
    a.x + a.w + 3 > b.x &&
    a.y < b.y + b.h + 3 &&
    a.y + a.h + 3 > b.y
  );
}

function convexHull(points: Pt[]): Pt[] {
  if (points.length < 3) return points;
  const pts = points.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: Pt, a: Pt, b: Pt) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function drawWarehouseGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  strokeColor: string,
  fillColor: string,
  bayColor: string,
  offline = false,
  selected = false
) {
  ctx.save();
  // Subtle 3D shadow base + isometric side extrusion
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.roundRect(cx - 10, cy + 5.5, 22, 4, 2);
  ctx.fill();

  // Isometric right-side depth wall
  ctx.fillStyle = strokeColor;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.moveTo(cx + 8, cy - 2);
  ctx.lineTo(cx + 12, cy - 4);
  ctx.lineTo(cx + 12, cy + 5);
  ctx.lineTo(cx + 8, cy + 7);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Main front warehouse facade
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = selected ? '#3B82F6' : strokeColor;
  ctx.lineWidth = selected ? 2.2 : 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 9, cy + 7);
  ctx.lineTo(cx - 9, cy - 2.5);
  ctx.lineTo(cx, cy - 8.5);
  ctx.lineTo(cx + 9, cy - 2.5);
  ctx.lineTo(cx + 9, cy + 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (offline) {
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 3);
    ctx.lineTo(cx + 5, cy + 5);
    ctx.moveTo(cx + 5, cy - 3);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    ctx.fillStyle = bayColor;
    ctx.fillRect(cx - 5.5, cy + 0.5, 4, 6.5);
    ctx.fillRect(cx + 1.5, cy + 0.5, 4, 6.5);
  }
  ctx.restore();
}

export function renderWarehouseLattice(
  ctx: CanvasRenderingContext2D,
  mode: 'classical' | 'quantum',
  graph: ScenarioGraph,
  solution: WarehouseSolution,
  mapper: ViewportMapper,
  convergeBlend: number,
  showGhosts: boolean,
  timeMs: number,
  theme: CanvasTheme,
  options?: {
    selectedHubId?: number | null;
  }
) {
  const nodes = graph.nodes;
  const hubs = graph.candidateHubs;
  if (nodes.length === 0 || hubs.length === 0) return;

  const selectedHubId = options?.selectedHubId ?? null;

  const clusterPts: Record<number, Pt[]> = {};
  for (const hId of solution.activeHubIds) {
    const hub = hubs[hId];
    if (hub) {
      clusterPts[hId] = [{ x: mapper.toPxX(hub.x), y: mapper.toPxY(hub.y) }];
    }
  }

  // 1. Assignment Spokes (highlight selected hub spokes, dim others)
  for (let i = 1; i < nodes.length; i++) {
    const hId = solution.assignments[i];
    const hub = hubs[hId];
    if (!hub) continue;
    const nx = mapper.toPxX(nodes[i].x);
    const ny = mapper.toPxY(nodes[i].y);
    const hx = mapper.toPxX(hub.x);
    const hy = mapper.toPxY(hub.y);
    if (clusterPts[hId]) clusterPts[hId].push({ x: nx, y: ny });

    const isSelectedHub = selectedHubId === hId;
    const dim = selectedHubId !== null && !isSelectedHub;

    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(hx, hy);
    ctx.strokeStyle =
      mode === 'classical'
        ? `rgba(${theme.classicalRgb}, ${dim ? 0.08 : isSelectedHub ? 0.55 : 0.25})`
        : lerpColorRgb(
            theme.quantumRgb,
            theme.groundRgb,
            convergeBlend,
            dim ? 0.08 : isSelectedHub ? 0.58 : 0.26
          );
    ctx.lineWidth = isSelectedHub ? 1.2 : 0.75;
    ctx.stroke();
  }

  // 2. Convex Hull Catchment Territory Polygons + Service Radius Halos
  ctx.save();
  for (const hId of solution.activeHubIds) {
    const pts = clusterPts[hId];
    if (!pts || pts.length < 3) continue;
    const hull = convexHull(pts);
    if (hull.length < 3) continue;

    const isSelectedHub = selectedHubId === hId;
    const dim = selectedHubId !== null && !isSelectedHub;

    ctx.beginPath();
    ctx.moveTo(hull[0].x, hull[0].y);
    for (let i = 1; i < hull.length; i++) {
      ctx.lineTo(hull[i].x, hull[i].y);
    }
    ctx.closePath();

    ctx.fillStyle =
      mode === 'classical'
        ? `rgba(${theme.classicalRgb}, ${dim ? 0.02 : isSelectedHub ? 0.14 : 0.06})`
        : lerpColorRgb(
            theme.quantumRgb,
            theme.groundRgb,
            convergeBlend,
            dim ? 0.02 : isSelectedHub ? 0.14 : 0.06
          );
    ctx.fill();

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle =
      mode === 'classical'
        ? `rgba(${theme.classicalRgb}, ${dim ? 0.15 : 0.45})`
        : lerpColorRgb(theme.quantumRgb, theme.groundRgb, convergeBlend, dim ? 0.15 : 0.45);
    ctx.lineWidth = isSelectedHub ? 1.5 : 1;
    ctx.stroke();
  }
  ctx.restore();

  // 3. Quantum Trotter Ghost Hub Candidates
  if (mode === 'quantum' && showGhosts && solution.ghostHubIds.length > 0) {
    const pulse = 1 + Math.sin(timeMs * 0.006) * 0.14;
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = `rgba(${theme.quantumRgb}, 0.5)`;
    ctx.lineWidth = 1.25;
    for (const gId of solution.ghostHubIds) {
      const hub = hubs[gId];
      if (!hub) continue;
      ctx.beginPath();
      ctx.arc(mapper.toPxX(hub.x), mapper.toPxY(hub.y), 13 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Customer Pins (dim unrelated customers when a hub is selected)
  for (let i = 1; i < nodes.length; i++) {
    const nd = nodes[i];
    const assignedHub = solution.assignments[i];
    const isSelectedCust = selectedHubId !== null && assignedHub === selectedHubId;
    const dim = selectedHubId !== null && !isSelectedCust;

    const px = mapper.toPxX(nd.x);
    const py = mapper.toPxY(nd.y);
    ctx.save();
    ctx.globalAlpha = dim ? 0.25 : 1;
    ctx.beginPath();
    ctx.arc(px, py, isSelectedCust ? 3.5 : 2.6, 0, Math.PI * 2);
    ctx.fillStyle = isSelectedCust ? '#22B8A5' : theme.isDark ? '#0B216B' : theme.surface;
    ctx.fill();
    ctx.strokeStyle = theme.inkPrimary;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  const placedBoxes: LabelBox[] = [];
  const placeBadge = (hx: number, hy: number, tag: string, isAlert: boolean) => {
    ctx.font = '600 9px "JetBrains Mono", monospace';
    const tw = ctx.measureText(tag).width + 10;
    const th = 14;
    const candidates: Array<{ x: number; y: number }> = [
      { x: hx - tw / 2, y: hy + 16 },
      { x: hx - tw / 2, y: hy - 30 },
      { x: hx + 18, y: hy - th / 2 },
      { x: hx - tw - 18, y: hy - th / 2 },
      { x: hx - tw / 2, y: hy + 32 },
    ];
    let chosen = candidates[0];
    for (const c of candidates) {
      const box = { x: c.x, y: c.y, w: tw, h: th };
      if (!placedBoxes.some((b) => boxesOverlap(b, box))) {
        chosen = c;
        break;
      }
    }
    placedBoxes.push({ x: chosen.x, y: chosen.y, w: tw, h: th });

    ctx.fillStyle = theme.surface;
    ctx.fillRect(chosen.x, chosen.y, tw, th);
    ctx.strokeStyle = isAlert ? '#EF4444' : 'rgba(34, 184, 165, 0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(chosen.x, chosen.y, tw, th);
    ctx.fillStyle = isAlert ? '#EF4444' : theme.inkPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, chosen.x + tw / 2, chosen.y + th / 2);
  };

  // 5. Offline / Disabled Hubs (inner dashed ring only, no 2nd outer halo)
  for (let hId = 0; hId < hubs.length; hId++) {
    const hub = hubs[hId];
    if (!isHubDisabled(hub, graph.disruptions)) continue;
    const hx = mapper.toPxX(hub.x);
    const hy = mapper.toPxY(hub.y);

    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([3, 3]);
    ctx.arc(hx, hy, 14.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    drawWarehouseGlyph(ctx, hx, hy, '#EF4444', theme.surface, '#EF4444', true, selectedHubId === hId);
    placeBadge(hx, hy, `H${String(hId + 1).padStart(2, '0')} · OFFLINE`, true);
  }

  // 6. Active Warehouses (Warehouse icon + single inner capacity ring, NO 2nd outer halo)
  for (const hId of solution.activeHubIds) {
    const hub = hubs[hId];
    if (!hub) continue;
    const hx = mapper.toPxX(hub.x);
    const hy = mapper.toPxY(hub.y);
    const load = solution.hubLoads[hId] ?? 0;
    const cap = Math.max(1, solution.hubCapacities[hId] ?? hub.capacity);
    const loadPct = (load / cap) * 100;
    const isOverloaded = loadPct > 95;
    const isWarning = !isOverloaded && loadPct > 85;
    const isSelected = selectedHubId === hId;
    const hubColor = isOverloaded
      ? '#EF4444'
      : isWarning
        ? '#F59E0B'
        : '#22B8A5';

    // Single inner circular capacity/utilization ring
    ctx.beginPath();
    ctx.arc(hx, hy, 14.5, 0, Math.PI * 2);
    ctx.strokeStyle = theme.hairline;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    const endAngle = -Math.PI / 2 + Math.min(1, loadPct / 100) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(hx, hy, 14.5, -Math.PI / 2, endAngle);
    ctx.strokeStyle = hubColor;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    drawWarehouseGlyph(ctx, hx, hy, hubColor, theme.surface, hubColor, false, isSelected);
    placeBadge(hx, hy, `H${String(hId + 1).padStart(2, '0')} · ${Math.round(loadPct)}%`, isOverloaded);
  }
}
