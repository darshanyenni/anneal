import {
  lerpColorRgb,
  type CanvasTheme,
  type ViewportMapper,
} from '@/components/canvas/canvasUtils';
import { latLngToWorld, worldToLatLng } from '@/engine/geoProjection';
import type {
  RoutingSolution,
  ScenarioGraph,
  SimulationStatus,
  TruckLiveStatus,
  TruckLocationEntry,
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

export interface TruckPixelPos {
  truckIdx: number;
  px: number;
  py: number;
  liveStatus?: TruckLiveStatus;
  headingRad?: number;
}

export function computeTruckPositionsPx(
  graph: ScenarioGraph,
  solution: RoutingSolution,
  mapper: ViewportMapper,
  simStatus: SimulationStatus,
  timeMs: number,
  truckLocations?: Record<string, TruckLocationEntry>,
  simulateLiveMovement?: boolean,
  fleetProgress?: number,
  fleetPlaying?: boolean
): TruckPixelPos[] {
  const nodes = graph.nodes;
  if (nodes.length === 0) return [];
  const depot = nodes[0];
  const dx0 = mapper.toPxX(depot.x);
  const dy0 = mapper.toPxY(depot.y);
  const [depotLat, depotLng] = worldToLatLng(
    depot.x,
    depot.y,
    graph.scenarioId,
    graph.geoBounds
  );
  const out: TruckPixelPos[] = [];
  const activeProgress =
    fleetProgress !== undefined
      ? fleetProgress
      : ((timeMs * 0.000085) % 1 + 1) % 1;

  for (let r = 0; r < solution.routes.length; r++) {
    const route = solution.routes[r];
    if (route.length === 0) continue;

    const loc = truckLocations?.[`T${r + 1}`];
    const hasCustomPos =
      loc &&
      (simulateLiveMovement ||
        loc.status !== 'At Depot' ||
        Math.abs(loc.lat - depotLat) > 0.006 ||
        Math.abs(loc.lng - depotLng) > 0.006);

    if (hasCustomPos && loc) {
      const [wx, wy] = latLngToWorld(
        loc.lat,
        loc.lng,
        graph.scenarioId,
        graph.geoBounds
      );
      out.push({
        truckIdx: r,
        px: mapper.toPxX(wx),
        py: mapper.toPxY(wy),
        liveStatus: loc.status,
        headingRad: ((loc.headingDeg - 90) * Math.PI) / 180,
      });
      continue;
    }

    const isAtResetDepot =
      !fleetPlaying && simStatus === 'idle' && activeProgress === 0;
    if (isAtResetDepot) {
      const angle = (r / Math.max(1, solution.routes.length)) * Math.PI * 2;
      out.push({
        truckIdx: r,
        px: dx0 + Math.cos(angle) * 18,
        py: dy0 + Math.sin(angle) * 18,
        liveStatus: loc?.status,
        headingRad: angle,
      });
      continue;
    }

    const pts: Array<[number, number]> = [[dx0, dy0]];
    for (let i = 0; i < route.length; i++) {
      const nd = nodes[route[i]];
      if (nd) pts.push([mapper.toPxX(nd.x), mapper.toPxY(nd.y)]);
    }
    pts.push([dx0, dy0]);

    if (pts.length < 2) {
      out.push({ truckIdx: r, px: dx0, py: dy0, liveStatus: loc?.status, headingRad: 0 });
      continue;
    }

    const t = ((activeProgress + r * 0.13) % 1 + 1) % 1;
    const scaled = t * (pts.length - 1);
    const idx = Math.min(pts.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    const p0 = pts[idx];
    const p1 = pts[idx + 1];
    out.push({
      truckIdx: r,
      px: p0[0] + (p1[0] - p0[0]) * frac,
      py: p0[1] + (p1[1] - p0[1]) * frac,
      liveStatus: loc?.status,
      headingRad: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]),
    });
  }

  return out;
}

function drawWarehouseSymbol(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  loadText: string,
  theme: CanvasTheme
) {
  ctx.save();
  // Status ring (Teal #22B8A5)
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fillStyle = theme.isDark ? 'rgba(34, 184, 165, 0.14)' : 'rgba(13, 148, 136, 0.10)';
  ctx.fill();
  ctx.strokeStyle = '#22B8A5';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Warehouse building silhouette
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = '#22B8A5';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 7);
  ctx.lineTo(x - 9, y - 3);
  ctx.lineTo(x, y - 8);
  ctx.lineTo(x + 9, y - 3);
  ctx.lineTo(x + 9, y + 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Two loading bays
  ctx.fillStyle = '#22B8A5';
  ctx.fillRect(x - 5.5, y + 1, 4, 6);
  ctx.fillRect(x + 1.5, y + 1, 4, 6);

  // Label + load badge
  ctx.font = '600 9px "JetBrains Mono", monospace';
  const badge = `${label} · ${loadText}`;
  const tw = ctx.measureText(badge).width + 10;
  ctx.fillStyle = theme.surface;
  ctx.fillRect(x - tw / 2, y + 18, tw, 15);
  ctx.strokeStyle = 'rgba(34, 184, 165, 0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - tw / 2, y + 18, tw, 15);
  ctx.fillStyle = theme.inkPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge, x, y + 25.5);
  ctx.restore();
}

function drawTruckSymbol(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  truckNum: number,
  selected: boolean,
  overloaded: boolean,
  theme: CanvasTheme,
  liveStatus?: TruckLiveStatus,
  headingRad?: number
) {
  ctx.save();
  const bodyColor = overloaded
    ? '#EF4444'
    : liveStatus === 'Delayed'
      ? '#FF8C1A'
      : liveStatus === 'Loading'
        ? '#7C3AED'
        : liveStatus === 'En Route'
          ? '#1E6BFF'
          : '#00E58F';

  // Directional heading pointer chevron
  if (headingRad !== undefined && Number.isFinite(headingRad)) {
    ctx.save();
    ctx.translate(x + Math.cos(headingRad) * 16, y + Math.sin(headingRad) * 16);
    ctx.rotate(headingRad);
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(-3, -3.5);
    ctx.lineTo(-1.5, 0);
    ctx.lineTo(-3, 3.5);
    ctx.closePath();
    ctx.fillStyle = bodyColor;
    ctx.fill();
    ctx.restore();
  }

  // Badge pill behind truck
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = selected ? '#3B82F6' : bodyColor;
  ctx.lineWidth = selected ? 2 : 1.4;
  ctx.beginPath();
  ctx.roundRect(x - 12, y - 9, 24, 17, 4);
  ctx.fill();
  ctx.stroke();

  // Truck cargo box + cab silhouette
  ctx.fillStyle = bodyColor;
  ctx.fillRect(x - 8, y - 5, 10, 7);
  ctx.fillRect(x + 2.5, y - 3, 5, 5);
  ctx.fillStyle = theme.inkPrimary;
  ctx.beginPath();
  ctx.arc(x - 4.5, y + 4, 1.8, 0, Math.PI * 2);
  ctx.arc(x + 4.5, y + 4, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Small truck number tag
  ctx.font = '600 8px "JetBrains Mono", monospace';
  ctx.fillStyle = theme.inkPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`T${truckNum}`, x, y - 10);
  ctx.restore();
}

function drawCustomerPin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  stopSeq: number | null,
  priority: number,
  highlighted: boolean,
  activeColor: string,
  theme: CanvasTheme
) {
  ctx.save();
  if (highlighted && stopSeq !== null) {
    // Numbered delivery stop badge
    ctx.beginPath();
    ctx.arc(x, y, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = activeColor;
    ctx.fill();
    ctx.strokeStyle = theme.surface;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(stopSeq), x, y + 0.5);
  } else {
    // Crisp location pin / diamond marker
    const r = priority === 3 ? 4.8 : 3.6;
    ctx.beginPath();
    ctx.arc(x, y - 1, r, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(x, y + r + 2.5);
    ctx.closePath();
    ctx.fillStyle = priority === 3 ? '#F59E0B' : theme.surface;
    ctx.fill();
    ctx.strokeStyle = theme.inkPrimary;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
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
  theme: CanvasTheme,
  options?: {
    selectedTruckId?: number | null;
    hiddenTruckIds?: number[];
    simStatus?: SimulationStatus;
    truckLocations?: Record<string, TruckLocationEntry>;
    simulateLiveMovement?: boolean;
    fleetProgress?: number;
    fleetPlaying?: boolean;
  }
) {
  const nodes = graph.nodes;
  if (nodes.length === 0) return;
  const depot = nodes[0];
  const dx0 = mapper.toPxX(depot.x);
  const dy0 = mapper.toPxY(depot.y);
  const selectedTruckId = options?.selectedTruckId ?? null;
  const hiddenTruckIds = options?.hiddenTruckIds ?? [];
  const simStatus = options?.simStatus ?? 'idle';

  // 1. Quantum Trotter Superposition Ghosts (when enabled)
  if (mode === 'quantum' && showGhosts && solution.replicaGhosts.length > 0) {
    const ghostAlpha = Math.max(
      0.04,
      Math.min(theme.isDark ? 0.22 : 0.16, 0.06 + trotterSpread * 0.14)
    );
    ctx.strokeStyle = `rgba(${theme.quantumRgb}, ${ghostAlpha.toFixed(3)})`;
    ctx.lineWidth = 1;
    for (let g = 0; g < solution.replicaGhosts.length; g++) {
      const ghostRoutes = solution.replicaGhosts[g];
      for (let r = 0; r < ghostRoutes.length; r++) {
        if (hiddenTruckIds.includes(r)) continue;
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

  // 2. Primary Routes with Classical (#F28B45) vs Quantum (#3984F6 -> #36B37E)
  const activeColor =
    mode === 'classical'
      ? theme.classical
      : lerpColorRgb(theme.quantumRgb, theme.groundRgb, convergeBlend);

  const selectedStopSeq = new Map<number, number>();
  const edgeList: [number, number, number, number][] = [];

  for (let r = 0; r < solution.routes.length; r++) {
    const route = solution.routes[r];
    if (route.length === 0) continue;

    if (selectedTruckId === r) {
      route.forEach((nid, idx) => selectedStopSeq.set(nid, idx + 1));
    }

    if (hiddenTruckIds.includes(r)) continue;

    const isSelected = selectedTruckId === r;
    const dimOthers = selectedTruckId !== null && !isSelected;

    ctx.save();
    ctx.strokeStyle = activeColor;
    ctx.globalAlpha = dimOthers ? 0.2 : isSelected ? 1 : 0.85;
    ctx.lineWidth = isSelected ? 2.8 : mode === 'classical' ? 1.4 : 1.75;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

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
    ctx.restore();
  }

  // 3. Classical Route Crossing '×' Markers
  if (mode === 'classical' && edgeList.length > 2) {
    ctx.strokeStyle = '#EF4444';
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

  // 4. Customer Location-Pin Markers (with numbered stop badges when selected)
  for (let i = 1; i < nodes.length; i++) {
    const nd = nodes[i];
    const px = mapper.toPxX(nd.x);
    const py = mapper.toPxY(nd.y);
    const stopSeq = selectedStopSeq.get(i) ?? null;
    drawCustomerPin(
      ctx,
      px,
      py,
      stopSeq,
      nd.priority,
      stopSeq !== null,
      activeColor,
      theme
    );
  }

  // 5. Primary Warehouse / Depot Symbol (Teal #22B8A5)
  const totalDemand = nodes.slice(1).reduce((s, n) => s + n.demand, 0);
  const cap = solution.vehicleCapacity ?? 120;
  const totalFleetCap = Math.max(1, solution.routes.length * cap);
  drawWarehouseSymbol(
    ctx,
    dx0,
    dy0,
    depot.label || 'DEPOT',
    `${totalDemand}/${totalFleetCap}u`,
    theme
  );

  // 6. Delivery Truck Symbols (synced with live truckLocations & route animation)
  const truckPositions = computeTruckPositionsPx(
    graph,
    solution,
    mapper,
    simStatus,
    timeMs,
    options?.truckLocations,
    options?.simulateLiveMovement,
    options?.fleetProgress,
    options?.fleetPlaying
  );
  for (const tp of truckPositions) {
    if (hiddenTruckIds.includes(tp.truckIdx)) continue;
    const route = solution.routes[tp.truckIdx] ?? [];
    const load = route.reduce((s, nid) => s + (nodes[nid]?.demand ?? 0), 0);
    drawTruckSymbol(
      ctx,
      tp.px,
      tp.py,
      tp.truckIdx + 1,
      selectedTruckId === tp.truckIdx,
      load > cap,
      theme,
      tp.liveStatus,
      tp.headingRad
    );
  }
}
