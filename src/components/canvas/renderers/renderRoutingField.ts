import {
  lerpColorRgb,
  type CanvasTheme,
  type ViewportMapper,
} from '@/components/canvas/canvasUtils';
import type {
  RoutingSolution,
  ScenarioGraph,
} from '@/types/simulation';

function segmentsIntersectPx(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): { x: number; y: number } | null {
  const denom = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / denom;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / denom;
  if (t > 0.04 && t < 0.96 && u > 0.04 && u < 0.96) {
    return { x: ax + t * (bx - ax), y: ay + t * (by - ay) };
  }
  return null;
}

export function renderRoutingField(
  ctx: CanvasRenderingContext2D,
  mode: 'classical' | 'quantum',
  graph: ScenarioGraph,
  solution: RoutingSolution,
  mapper: ViewportMapper,
  convergeBlend: number,
  trotterSpread: number,
  showGhosts: boolean,
  timeMs: number,
  theme: CanvasTheme
) {
  const nodes = graph.nodes;
  if (nodes.length === 0) return;
  const depot = nodes[0];
  const dx0 = mapper.toPxX(depot.x);
  const dy0 = mapper.toPxY(depot.y);

  // 1. Quantum Trotter Superposition Ghosts (when enabled)
  if (mode === 'quantum' && showGhosts && solution.replicaGhosts.length > 0) {
    const ghostAlpha = Math.max(
      0.04,
      Math.min(theme.isDark ? 0.24 : 0.18, 0.06 + trotterSpread * 0.16)
    );
    ctx.strokeStyle = `rgba(${theme.quantumRgb}, ${ghostAlpha.toFixed(3)})`;
    ctx.lineWidth = 1;
    for (let g = 0; g < solution.replicaGhosts.length; g++) {
      const ghostRoutes = solution.replicaGhosts[g];
      for (let r = 0; r < ghostRoutes.length; r++) {
        const route = ghostRoutes[r];
        if (route.length === 0) continue;
        ctx.beginPath();
        ctx.moveTo(dx0, dy0);
        for (let i = 0; i < route.length; i++) {
          const nd = nodes[route[i]];
          if (nd) ctx.lineTo(mapper.toPxX(nd.x), mapper.toPxY(nd.y));
        }
        ctx.lineTo(dx0, dy0);
        ctx.stroke();
      }
    }
  }

  // 2. Primary Routes with smooth Cobalt -> Emerald lerp
  const activeColor =
    mode === 'classical'
      ? theme.classical
      : lerpColorRgb(theme.quantumRgb, theme.groundRgb, convergeBlend);

  ctx.save();
  ctx.strokeStyle = activeColor;
  ctx.lineWidth = mode === 'classical' ? 1.4 : 1.75;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (mode === 'quantum' && theme.isDark) {
    ctx.shadowColor =
      convergeBlend > 0.5 ? theme.groundGlow : theme.quantumGlow;
    ctx.shadowBlur = 8;
  }

  const edgeList: [number, number, number, number][] = [];

  for (let r = 0; r < solution.routes.length; r++) {
    const route = solution.routes[r];
    if (route.length === 0) continue;

    ctx.beginPath();
    ctx.moveTo(dx0, dy0);
    let prevX = dx0;
    let prevY = dy0;

    for (let i = 0; i < route.length; i++) {
      const nd = nodes[route[i]];
      if (!nd) continue;
      const nx = mapper.toPxX(nd.x);
      const ny = mapper.toPxY(nd.y);
      ctx.lineTo(nx, ny);
      if (mode === 'classical' && edgeList.length < 180) {
        edgeList.push([prevX, prevY, nx, ny]);
      }
      prevX = nx;
      prevY = ny;
    }
    ctx.lineTo(dx0, dy0);
    ctx.stroke();

    if (mode === 'quantum' && route.length > 0) {
      const firstNd = nodes[route[0]];
      if (firstNd) {
        const t = (timeMs * 0.00045 + r * 0.17) % 1;
        const fx = mapper.toPxX(firstNd.x);
        const fy = mapper.toPxY(firstNd.y);
        const mx = dx0 + (fx - dx0) * t;
        const my = dy0 + (fy - dy0) * t;
        ctx.fillStyle = activeColor;
        ctx.beginPath();
        ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // 3. Classical Route Crossing '×' Markers
  if (mode === 'classical' && edgeList.length > 2) {
    ctx.strokeStyle = theme.classical;
    ctx.lineWidth = 1.25;
    let marked = 0;
    for (let i = 0; i < edgeList.length && marked < 36; i++) {
      const [ax, ay, bx, by] = edgeList[i];
      for (let j = i + 2; j < edgeList.length && marked < 36; j++) {
        const [cx, cy, dx, dy] = edgeList[j];
        const hit = segmentsIntersectPx(ax, ay, bx, by, cx, cy, dx, dy);
        if (hit) {
          ctx.beginPath();
          ctx.moveTo(hit.x - 3, hit.y - 3);
          ctx.lineTo(hit.x + 3, hit.y + 3);
          ctx.moveTo(hit.x + 3, hit.y - 3);
          ctx.lineTo(hit.x - 3, hit.y + 3);
          ctx.stroke();
          marked++;
        }
      }
    }
  }

  // 4. Demand Nodes (sized 2.5px - 6px)
  for (let i = 1; i < nodes.length; i++) {
    const nd = nodes[i];
    const px = mapper.toPxX(nd.x);
    const py = mapper.toPxY(nd.y);
    const r = 2.5 + Math.min(3.5, (nd.demand / 18) * 3.5);

    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = theme.isDark ? '#1E2534' : theme.surface;
    ctx.fill();
    ctx.strokeStyle = theme.inkPrimary;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    if (nd.priority === 3) {
      ctx.beginPath();
      ctx.arc(px, py, 1.35, 0, Math.PI * 2);
      ctx.fillStyle = activeColor;
      ctx.fill();
    }
  }

  // 5. Primary Depot (double-bordered architectural square with crosshairs)
  ctx.save();
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.inkPrimary;
  ctx.lineWidth = 1.5;
  ctx.fillRect(dx0 - 7, dy0 - 7, 14, 14);
  ctx.strokeRect(dx0 - 7, dy0 - 7, 14, 14);
  ctx.strokeStyle = activeColor;
  ctx.lineWidth = 1.1;
  ctx.strokeRect(dx0 - 4, dy0 - 4, 8, 8);
  ctx.beginPath();
  ctx.moveTo(dx0 - 10, dy0);
  ctx.lineTo(dx0 + 10, dy0);
  ctx.moveTo(dx0, dy0 - 10);
  ctx.lineTo(dx0, dy0 + 10);
  ctx.strokeStyle = theme.isDark
    ? 'rgba(243, 245, 248, 0.35)'
    : 'rgba(17, 19, 21, 0.35)';
  ctx.stroke();
  ctx.restore();
}
