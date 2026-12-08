import { COLORS, type ViewportMapper } from '@/components/canvas/canvasUtils';
import type {
  ScenarioGraph,
  SimulationStatus,
  WarehouseSolution,
} from '@/types/simulation';

interface Pt {
  x: number;
  y: number;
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

function drawOctagon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (Math.PI / 4) * i + Math.PI / 8;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function renderWarehouseLattice(
  ctx: CanvasRenderingContext2D,
  mode: 'classical' | 'quantum',
  graph: ScenarioGraph,
  solution: WarehouseSolution,
  mapper: ViewportMapper,
  status: SimulationStatus,
  showGhosts: boolean,
  timeMs: number
) {
  const nodes = graph.nodes;
  const hubs = graph.candidateHubs;
  if (nodes.length === 0 || hubs.length === 0) return;

  const baseColor =
    mode === 'classical'
      ? COLORS.classical
      : status === 'converged'
        ? COLORS.ground
        : COLORS.quantum;

  // Group points by assigned hub for catchment hulls
  const clusterPts: Record<number, Pt[]> = {};
  for (const hId of solution.activeHubIds) {
    const hub = hubs[hId];
    if (hub) {
      clusterPts[hId] = [{ x: mapper.toPxX(hub.x), y: mapper.toPxY(hub.y) }];
    }
  }

  // 1. Assignment Spokes (0.75px translucent)
  ctx.strokeStyle =
    mode === 'classical'
      ? 'rgba(255, 59, 0, 0.22)'
      : status === 'converged'
        ? 'rgba(0, 153, 101, 0.22)'
        : 'rgba(0, 71, 255, 0.22)';
  ctx.lineWidth = 0.75;

  ctx.beginPath();
  for (let i = 1; i < nodes.length; i++) {
    const hId = solution.assignments[i];
    const hub = hubs[hId];
    if (!hub) continue;
    const nx = mapper.toPxX(nodes[i].x);
    const ny = mapper.toPxY(nodes[i].y);
    const hx = mapper.toPxX(hub.x);
    const hy = mapper.toPxY(hub.y);
    ctx.moveTo(nx, ny);
    ctx.lineTo(hx, hy);
    if (clusterPts[hId]) clusterPts[hId].push({ x: nx, y: ny });
  }
  ctx.stroke();

  // 2. Convex Hull Catchment Territory Polygons
  ctx.save();
  for (const hId of solution.activeHubIds) {
    const pts = clusterPts[hId];
    if (!pts || pts.length < 3) continue;
    const hull = convexHull(pts);
    if (hull.length < 3) continue;

    ctx.beginPath();
    ctx.moveTo(hull[0].x, hull[0].y);
    for (let i = 1; i < hull.length; i++) {
      ctx.lineTo(hull[i].x, hull[i].y);
    }
    ctx.closePath();

    ctx.fillStyle =
      mode === 'classical'
        ? 'rgba(255, 59, 0, 0.055)'
        : status === 'converged'
          ? 'rgba(0, 153, 101, 0.055)'
          : 'rgba(0, 71, 255, 0.055)';
    ctx.fill();

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle =
      mode === 'classical'
        ? 'rgba(255, 59, 0, 0.35)'
        : 'rgba(0, 71, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();

  // 3. Quantum Trotter Ghost Hub Candidates
  if (mode === 'quantum' && showGhosts && solution.ghostHubIds.length > 0) {
    const pulse = 1 + Math.sin(timeMs * 0.006) * 0.14;
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(0, 71, 255, 0.45)';
    ctx.lineWidth = 1.25;
    for (const gId of solution.ghostHubIds) {
      const hub = hubs[gId];
      if (!hub) continue;
      ctx.beginPath();
      ctx.arc(mapper.toPxX(hub.x), mapper.toPxY(hub.y), 11 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Demand Nodes
  for (let i = 1; i < nodes.length; i++) {
    const nd = nodes[i];
    const px = mapper.toPxX(nd.x);
    const py = mapper.toPxY(nd.y);
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.surface;
    ctx.fill();
    ctx.strokeStyle = COLORS.inkPrimary;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 5. Active Hubs with Load Gauge Arcs & Tags
  for (const hId of solution.activeHubIds) {
    const hub = hubs[hId];
    if (!hub) continue;
    const hx = mapper.toPxX(hub.x);
    const hy = mapper.toPxY(hub.y);
    const load = solution.hubLoads[hId] ?? 0;
    const cap = Math.max(1, solution.hubCapacities[hId] ?? hub.capacity);
    const loadPct = (load / cap) * 100;
    const isOverloaded = loadPct > 95;

    // Classical overload pulse ring
    if (mode === 'classical' && isOverloaded) {
      const pulse = 14 + Math.sin(timeMs * 0.008) * 3;
      ctx.beginPath();
      ctx.arc(hx, hy, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 59, 0, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Circular load-gauge arc (0° - 360°)
    const arcColor =
      isOverloaded
        ? COLORS.classical
        : mode === 'quantum' && status === 'converged'
          ? COLORS.ground
          : baseColor;

    ctx.beginPath();
    ctx.arc(hx, hy, 11.5, 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.hairline;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const endAngle = -Math.PI / 2 + Math.min(1, loadPct / 100) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(hx, hy, 11.5, -Math.PI / 2, endAngle);
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Machined octagonal hub marker
    drawOctagon(ctx, hx, hy, 6.5);
    ctx.fillStyle = COLORS.surface;
    ctx.fill();
    ctx.strokeStyle = COLORS.inkPrimary;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Mono tag
    const tag = `H${String(hId + 1).padStart(2, '0')} · ${Math.round(loadPct)}%`;
    ctx.font = '600 9px "JetBrains Mono", monospace';
    const tw = ctx.measureText(tag).width + 8;
    ctx.fillStyle = COLORS.surface;
    ctx.fillRect(hx - tw / 2, hy + 14, tw, 13);
    ctx.strokeStyle = isOverloaded ? COLORS.classical : COLORS.hairline;
    ctx.lineWidth = 1;
    ctx.strokeRect(hx - tw / 2, hy + 14, tw, 13);
    ctx.fillStyle = isOverloaded ? COLORS.classical : COLORS.inkPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, hx, hy + 20.5);
  }
}
