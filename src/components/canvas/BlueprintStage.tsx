import { useEffect, useRef, useState } from 'react';
import { GripVertical, X } from 'lucide-react';
import {
  createViewportMapper,
  drawDisruptions,
  drawDraftingGridAndRulers,
  drawScenarioBackdrop,
  getCanvasTheme,
  setupHiDpiCanvas,
} from '@/components/canvas/canvasUtils';
import {
  computeTruckPositionsPx,
  renderRoutingField,
} from '@/components/canvas/renderers/renderRoutingField';
import { renderSchedulingResonance } from '@/components/canvas/renderers/renderSchedulingResonance';
import { renderWarehouseLattice } from '@/components/canvas/renderers/renderWarehouseLattice';
import { isHubDisabled } from '@/engine/scenarios';
import { worldToLatLng } from '@/engine/geoProjection';
import { annealWorkerClient } from '@/engine/workerClient';
import { useThemeStore } from '@/hooks/useTheme';
import {
  getSharedFleetProgress,
  peekSharedFleetProgress,
  useSimulationStore,
} from '@/store/useSimulationStore';
import type { ChaosTool, WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

interface HoverInspection {
  px: number;
  py: number;
  title: string;
  classicalLine: string;
  quantumLine: string;
}

interface Shockwave {
  id: string;
  wx: number;
  wy: number;
  createdAt: number;
  maxRadius: number;
}

const ARMED_SHORT_NAMES: Record<ChaosTool, string> = {
  flood_corridor: 'FLOOD',
  hub_outage: 'OUTAGE',
  demand_spike: 'SPIKE',
  dock_strike: 'STRIKE',
};

function computeBlastImpactLabel(
  tool: ChaosTool,
  px: number,
  py: number,
  width: number,
  height: number,
  snap: WorkerSnapshot | null
): string {
  if (!snap || !snap.graph) return 'IMPACT: SCANNING...';
  const mapper = createViewportMapper(width, height);
  const wx = mapper.toWorldX(px);
  const wy = mapper.toWorldY(py);
  const rad = tool === 'hub_outage' ? 0.07 : 0.11;

  if (snap.domain === 'scheduling') {
    const dockCount = Math.max(1, snap.graph.docks.length);
    const padL = mapper.frameX + 46;
    const padR = width - (width < 520 ? 14 : 30);
    const padT = mapper.frameY + 14;
    const splitY = padT + (height - padT - mapper.bottomMargin) * 0.72;
    const ganttW = Math.max(120, padR - padL);
    const ganttH = Math.max(80, splitY - padT - 10);
    const dockIdx = Math.max(
      0,
      Math.min(dockCount - 1, Math.floor(((py - padT) / ganttH) * dockCount))
    );
    const hour = Math.max(0, Math.min(24, Math.round(((px - padL) / ganttW) * 24)));
    return `IMPACT: DOCK-${String(dockIdx + 1).padStart(2, '0')} · ${String(Math.max(0, hour - 3)).padStart(2, '0')}h–${String(Math.min(24, hour + 3)).padStart(2, '0')}h`;
  }

  let affectedNodes = 0;
  for (let i = 1; i < snap.graph.nodes.length; i++) {
    const nd = snap.graph.nodes[i];
    if (Math.hypot(nd.x - wx, nd.y - wy) < rad) affectedNodes++;
  }

  if (tool === 'hub_outage' && snap.graph.candidateHubs.length > 0) {
    let affectedHubs = 0;
    let firstHub = '';
    for (const hub of snap.graph.candidateHubs) {
      if (Math.hypot(hub.x - wx, hub.y - wy) < rad) {
        if (!firstHub) firstHub = `H${String(hub.id + 1).padStart(2, '0')}`;
        affectedHubs++;
      }
    }
    if (affectedHubs > 0) {
      return `IMPACT: HUB ${firstHub} + ${affectedNodes} NODES`;
    }
  }

  return `IMPACT: ${affectedNodes} NODES`;
}

function findHoverTarget(
  px: number,
  py: number,
  width: number,
  height: number,
  snap: WorkerSnapshot | null
): HoverInspection | null {
  if (!snap || !snap.graph) return null;
  const storeState = useSimulationStore.getState();
  const mapper =
    snap.domain === 'warehouse'
      ? createViewportMapper(
          width,
          height,
          24,
          24,
          storeState.hubZoom,
          storeState.hubPan.x,
          storeState.hubPan.y
        )
      : createViewportMapper(width, height);
  const { graph, classicalSolution, quantumSolution } = snap;
  const hitRadius = 16;

  if (
    snap.domain === 'routing' &&
    classicalSolution.kind === 'routing' &&
    quantumSolution.kind === 'routing'
  ) {
    let bestIdx = -1;
    let bestDist = hitRadius;
    let bestPx = 0;
    let bestPy = 0;

    for (let i = 0; i < graph.nodes.length; i++) {
      const nd = graph.nodes[i];
      const nx = mapper.toPxX(nd.x);
      const ny = mapper.toPxY(nd.y);
      const d = Math.hypot(px - nx, py - ny);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
        bestPx = nx;
        bestPy = ny;
      }
    }

    if (bestIdx !== -1) {
      const nd = graph.nodes[bestIdx];
      if (nd.isDepot) {
        return {
          px: bestPx,
          py: bestPy,
          title: `DEPOT · ${nd.label}`,
          classicalLine: `CL: ${classicalSolution.routes.filter((r) => r.length > 0).length} active routes`,
          quantumLine: `Q: ${quantumSolution.routes.filter((r) => r.length > 0).length} balanced routes`,
        };
      }
      const cRoute = classicalSolution.routes.findIndex((r) => r.includes(bestIdx));
      const qRoute = quantumSolution.routes.findIndex((r) => r.includes(bestIdx));
      return {
        px: bestPx,
        py: bestPy,
        title: `${nd.label} · DEM ${nd.demand}u`,
        classicalLine: `CLASSICAL: RTE-${String(Math.max(1, cRoute + 1)).padStart(2, '0')}`,
        quantumLine: `QUANTUM: RTE-${String(Math.max(1, qRoute + 1)).padStart(2, '0')}`,
      };
    }
  }

  if (
    snap.domain === 'warehouse' &&
    classicalSolution.kind === 'warehouse' &&
    quantumSolution.kind === 'warehouse'
  ) {
    for (let h = 0; h < graph.candidateHubs.length; h++) {
      const hub = graph.candidateHubs[h];
      const hx = mapper.toPxX(hub.x);
      const hy = mapper.toPxY(hub.y);
      if (Math.hypot(px - hx, py - hy) < 18) {
        const cActive = classicalSolution.activeHubIds.includes(h);
        const qActive = quantumSolution.activeHubIds.includes(h);
        const cPct = cActive
          ? `${Math.round(((classicalSolution.hubLoads[h] ?? 0) / Math.max(1, hub.capacity)) * 100)}%`
          : 'CLOSED';
        const qPct = qActive
          ? `${Math.round(((quantumSolution.hubLoads[h] ?? 0) / Math.max(1, hub.capacity)) * 100)}%`
          : 'CLOSED';
        return {
          px: hx,
          py: hy,
          title: `${hub.label} · CAP ${hub.capacity}u`,
          classicalLine: `CLASSICAL: ${cPct}`,
          quantumLine: `QUANTUM: ${qPct}`,
        };
      }
    }
    for (let i = 1; i < graph.nodes.length; i++) {
      const nd = graph.nodes[i];
      const nx = mapper.toPxX(nd.x);
      const ny = mapper.toPxY(nd.y);
      if (Math.hypot(px - nx, py - ny) < 14) {
        const cHub = classicalSolution.assignments[i] ?? 0;
        const qHub = quantumSolution.assignments[i] ?? 0;
        return {
          px: nx,
          py: ny,
          title: `${nd.label} · DEM ${nd.demand}u`,
          classicalLine: `CLASSICAL: HUB-${String(cHub + 1).padStart(2, '0')}`,
          quantumLine: `QUANTUM: HUB-${String(qHub + 1).padStart(2, '0')}`,
        };
      }
    }
  }

  if (
    snap.domain === 'scheduling' &&
    classicalSolution.kind === 'scheduling' &&
    quantumSolution.kind === 'scheduling'
  ) {
    const docks = graph.docks;
    const dockCount = Math.max(1, docks.length);
    const showStrip = useSimulationStore.getState().showBifurcationStrip;
    const padL = mapper.frameX + 64;
    const padR = width - (width < 520 ? 14 : 30);
    const padT = mapper.frameY + 14;
    const availH = height - padT - mapper.bottomMargin;
    const splitY = showStrip ? padT + availH * 0.72 : height - mapper.bottomMargin;
    const ganttW = Math.max(120, padR - padL);
    const ganttH = Math.max(80, splitY - padT - (showStrip ? 10 : 0));
    const laneH = ganttH / dockCount;
    const maxSlot = 24;

    if (px >= padL && px <= padR && py >= padT && py <= padT + ganttH) {
      const curtainPx = (useSimulationStore.getState().phaseCurtain / 100) * width;
      const activeSol = px < curtainPx ? classicalSolution : quantumSolution;
      for (const b of activeSol.blocks) {
        const x1 = padL + (b.startSlot / maxSlot) * ganttW;
        const x2 = padL + (b.endSlot / maxSlot) * ganttW;
        const y1 = padT + b.dockId * laneH;
        const y2 = y1 + laneH;
        if (px >= x1 && px <= x2 && py >= y1 && py <= y2) {
          const cb = classicalSolution.blocks.find((x) => x.shipmentId === b.shipmentId);
          const qb = quantumSolution.blocks.find((x) => x.shipmentId === b.shipmentId);
          return {
            px: (x1 + x2) / 2,
            py: (y1 + y2) / 2,
            title: `WAVE WV-${String(b.shipmentId + 1).padStart(3, '0')}`,
            classicalLine: cb
              ? `CL: D${cb.dockId + 1} [${cb.startSlot}h–${cb.endSlot}h]${cb.hasConflict ? ' CONFLICT' : ''}`
              : 'CL: —',
            quantumLine: qb
              ? `Q: D${qb.dockId + 1} [${qb.startSlot}h–${qb.endSlot}h]${qb.hasConflict ? ' CONFLICT' : ''}`
              : 'Q: —',
          };
        }
      }
    }
  }

  return null;
}

export function BlueprintStage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 800, height: 500 });
  const draggingRef = useRef(false);
  const pointerRef = useRef<{ x: number; y: number; inside: boolean }>({
    x: 0,
    y: 0,
    inside: false,
  });
  const hoverRef = useRef<HoverInspection | null>(null);
  const shockwavesRef = useRef<Shockwave[]>([]);
  const convergeBlendRef = useRef<number>(0);
  const panDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0, moved: false });

  const [isDraggingCurtain, setIsDraggingCurtain] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverInspection | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<{
    title: string;
    subtitle: string;
    rows: Array<{ label: string; value: string; warn?: boolean }>;
    action?: { label: string; onClick: () => void; danger?: boolean };
  } | null>(null);

  const {
    domain,
    hubZoom,
    comparisonMode,
    phaseCurtain,
    setPhaseCurtain,
    armedChaosTool,
    toggleChaosTool,
    detonateChaos,
    setSelectedTruckId,
    openTruckDrawer,
    setSelectedHubId,
    setHubZoom,
    setHubPan,
    toggleHubOutage,
    avgSpeedKmh,
    stopDwellMin,
  } = useSimulationStore();

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        sizeRef.current = {
          width: Math.max(200, entry.contentRect.width),
          height: Math.max(200, entry.contentRect.height),
        };
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Main 60fps requestAnimationFrame loop
  useEffect(() => {
    let rafId = 0;

    const frame = (timeMs: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const { width, height } = sizeRef.current;
          setupHiDpiCanvas(canvas, ctx, width, height);

          const isDark = useThemeStore.getState().theme === 'dark';
          const theme = getCanvasTheme(isDark);
          const store = useSimulationStore.getState();

          const currentCurtain = store.phaseCurtain;
          const curtainPx =
            store.comparisonMode === 'classical'
              ? width
              : store.comparisonMode === 'quantum'
                ? 0
                : (currentCurtain / 100) * width;
          const snap = annealWorkerClient.getLatestSnapshot();
          const mapper =
            snap?.domain === 'warehouse'
              ? createViewportMapper(width, height, 24, 24, store.hubZoom, store.hubPan.x, store.hubPan.y)
              : createViewportMapper(width, height);

          // Smooth color lerp (Cobalt -> Emerald) across frames
          const targetBlend = snap?.status === 'converged' ? 1 : 0;
          convergeBlendRef.current +=
            (targetBlend - convergeBlendRef.current) * 0.08;
          const blend = convergeBlendRef.current;

          // 1. Drafting grid + architectural rulers
          const showRulers = !snap || snap.domain !== 'scheduling';
          drawDraftingGridAndRulers(ctx, width, height, mapper, theme, showRulers);

          // 2. Scenario geographic backdrop
          if (snap && snap.domain !== 'scheduling') {
            drawScenarioBackdrop(ctx, snap.scenarioId, mapper, theme);
          }

          // 3. Phase Curtain Clipped Rendering
          if (snap && snap.graph) {
            const { graph, classicalSolution, quantumSolution, trotterSpread } = snap;
            const ghostsOn = store.showGhosts;

            const fleetProgress = getSharedFleetProgress(timeMs);
            const routeOpts = {
              selectedTruckId: store.selectedTruckId,
              hiddenTruckIds: store.hiddenTruckIds,
              simStatus: store.status,
              truckLocations: store.truckLocations,
              simulateLiveMovement: store.simulateLiveMovement,
              fleetProgress,
              fleetPlaying: store.fleetPlaying,
            };

            const hubOpts = { selectedHubId: store.selectedHubId };
            const schedOpts = { showBifurcationStrip: store.showBifurcationStrip };

            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, curtainPx, height);
            ctx.clip();
            if (snap.domain === 'routing' && classicalSolution.kind === 'routing') {
              renderRoutingField(ctx, 'classical', graph, classicalSolution, mapper, 0, trotterSpread, false, timeMs, theme, routeOpts);
            } else if (snap.domain === 'warehouse' && classicalSolution.kind === 'warehouse') {
              renderWarehouseLattice(ctx, 'classical', graph, classicalSolution, mapper, 0, false, timeMs, theme, hubOpts);
            } else if (snap.domain === 'scheduling' && classicalSolution.kind === 'scheduling') {
              renderSchedulingResonance(ctx, 'classical', graph, classicalSolution, width, height, mapper, 0, theme, schedOpts);
            }
            ctx.restore();

            ctx.save();
            ctx.beginPath();
            ctx.rect(curtainPx, 0, width - curtainPx, height);
            ctx.clip();
            if (snap.domain === 'routing' && quantumSolution.kind === 'routing') {
              renderRoutingField(ctx, 'quantum', graph, quantumSolution, mapper, blend, trotterSpread, ghostsOn, timeMs, theme, routeOpts);
            } else if (snap.domain === 'warehouse' && quantumSolution.kind === 'warehouse') {
              renderWarehouseLattice(ctx, 'quantum', graph, quantumSolution, mapper, blend, ghostsOn, timeMs, theme, hubOpts);
            } else if (snap.domain === 'scheduling' && quantumSolution.kind === 'scheduling') {
              renderSchedulingResonance(ctx, 'quantum', graph, quantumSolution, width, height, mapper, blend, theme, schedOpts);
            }
            ctx.restore();
          }

          // 4. Active Disruption Zones
          drawDisruptions(ctx, store.disruptions, width, height, mapper, timeMs, theme);

          // 5. Expanding Concentric Chaos Shockwaves (650ms ease-out)
          const now = performance.now();
          if (shockwavesRef.current.length > 0) {
            shockwavesRef.current = shockwavesRef.current.filter(
              (sw) => now - sw.createdAt < 650
            );
            for (const sw of shockwavesRef.current) {
              const progress = (now - sw.createdAt) / 650;
              const eased = 1 - Math.pow(1 - progress, 3);
              const sx = mapper.toPxX(sw.wx);
              const sy = mapper.toPxY(sw.wy);
              const maxR = sw.maxRadius * mapper.fitSize;

              for (const ringMul of [1.0, 0.62]) {
                const r = maxR * eased * ringMul;
                const alpha = Math.max(0, (1 - progress) * 0.75);
                ctx.beginPath();
                ctx.arc(sx, sy, r, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(${theme.classicalRgb}, ${alpha.toFixed(3)})`;
                ctx.lineWidth = 2 * (1 - progress) + 0.5;
                ctx.stroke();
              }
            }
          }

          // 6. Live Armed Blast-Radius Targeting Ring & Impact Preview
          if (store.armedChaosTool && pointerRef.current.inside) {
            const { x: mx, y: my } = pointerRef.current;
            const radNorm = store.armedChaosTool === 'hub_outage' ? 0.07 : 0.11;
            const radPx = radNorm * mapper.fitSize;

            ctx.save();
            if (snap?.domain === 'scheduling' && snap.graph) {
              const dockCount = Math.max(1, snap.graph.docks.length);
              const padL = mapper.frameX + 46;
              const padR = width - (width < 520 ? 14 : 30);
              const padT = mapper.frameY + 14;
              const splitY = padT + (height - padT - mapper.bottomMargin) * 0.72;
              const ganttH = Math.max(80, splitY - padT - 10);
              const laneH = ganttH / dockCount;
              const dockIdx = Math.max(0, Math.min(dockCount - 1, Math.floor(((my - padT) / ganttH) * dockCount)));
              ctx.fillStyle = `rgba(${theme.classicalRgb}, 0.14)`;
              ctx.fillRect(padL, padT + dockIdx * laneH, padR - padL, laneH);
              ctx.strokeStyle = theme.classical;
              ctx.lineWidth = 1.25;
              ctx.strokeRect(padL, padT + dockIdx * laneH, padR - padL, laneH);
            } else {
              ctx.beginPath();
              ctx.arc(mx, my, radPx, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(${theme.classicalRgb}, 0.08)`;
              ctx.fill();
              ctx.setLineDash([5, 4]);
              ctx.strokeStyle = theme.classical;
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }

            const impactText = computeBlastImpactLabel(
              store.armedChaosTool,
              mx,
              my,
              width,
              height,
              snap
            );
            ctx.setLineDash([]);
            ctx.font = '600 10px "JetBrains Mono", monospace';
            const tw = ctx.measureText(impactText).width + 12;
            const labelX = Math.min(width - tw - 8, Math.max(8, mx - tw / 2));
            const labelY = Math.max(8, my - radPx - 24);
            ctx.fillStyle = theme.inkPrimary;
            ctx.fillRect(labelX, labelY, tw, 18);
            ctx.fillStyle = theme.canvas;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(impactText, labelX + 6, labelY + 9);
            ctx.restore();
          }

          // 7. Targeting Crosshair on hovered/tapped entity
          const hovered = hoverRef.current;
          if (hovered && !store.armedChaosTool) {
            ctx.save();
            ctx.strokeStyle = theme.inkPrimary;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(hovered.px, hovered.py, 8, 0, Math.PI * 2);
            ctx.moveTo(hovered.px - 12, hovered.py);
            ctx.lineTo(hovered.px + 12, hovered.py);
            ctx.moveTo(hovered.px, hovered.py - 12);
            ctx.lineTo(hovered.px, hovered.py + 12);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const updateCurtainFromClientX = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPhaseCurtain(pct);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    pointerRef.current = { x: px, y: py, inside: true };

    if (draggingRef.current) {
      updateCurtainFromClientX(e.clientX);
      hoverRef.current = null;
      setHoverInfo(null);
      return;
    }

    if (panDragRef.current.active) {
      const dx = e.clientX - panDragRef.current.startX;
      const dy = e.clientY - panDragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        panDragRef.current.moved = true;
      }
      setHubPan({
        x: panDragRef.current.origPanX + dx,
        y: panDragRef.current.origPanY + dy,
      });
      return;
    }

    if (armedChaosTool || e.pointerType === 'touch') {
      return;
    }

    const hit = findHoverTarget(
      px,
      py,
      rect.width,
      rect.height,
      annealWorkerClient.getLatestSnapshot()
    );
    hoverRef.current = hit;
    setHoverInfo(hit);
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingRef.current || panDragRef.current.moved) {
      panDragRef.current.moved = false;
      return;
    }
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (armedChaosTool) {
      const st = useSimulationStore.getState();
      const mapper = createViewportMapper(
        rect.width,
        rect.height,
        24,
        24,
        st.hubZoom,
        st.hubPan.x,
        st.hubPan.y
      );
      const wx = Math.max(0.05, Math.min(0.95, mapper.toWorldX(px)));
      const wy = Math.max(0.05, Math.min(0.95, mapper.toWorldY(py)));

      shockwavesRef.current.push({
        id: `sw-${Date.now()}`,
        wx,
        wy,
        createdAt: performance.now(),
        maxRadius: armedChaosTool === 'hub_outage' ? 0.14 : 0.2,
      });

      detonateChaos(wx, wy);
      return;
    }

    // Click inspection for Trucks, Warehouse & Customers in Route Optimization
    const snap = annealWorkerClient.getLatestSnapshot();
    if (
      snap &&
      snap.graph &&
      snap.domain === 'routing' &&
      snap.quantumSolution.kind === 'routing' &&
      snap.classicalSolution.kind === 'routing'
    ) {
      const st = useSimulationStore.getState();
      const mapper = createViewportMapper(
        rect.width,
        rect.height,
        24,
        24,
        st.hubZoom,
        st.hubPan.x,
        st.hubPan.y
      );
      const isClassicalSide =
        st.comparisonMode === 'classical'
          ? true
          : st.comparisonMode === 'quantum'
            ? false
            : px < (phaseCurtain / 100) * rect.width;
      const sol = isClassicalSide ? snap.classicalSolution : snap.quantumSolution;
      const sideLabel = isClassicalSide ? 'Classical Heuristic' : 'Quantum-Inspired SQA';
      const cap = sol.vehicleCapacity ?? 120;
      const nodes = snap.graph.nodes;

      // 1. Check Truck Markers
      const currentProgress = peekSharedFleetProgress();
      const trucks = computeTruckPositionsPx(
        snap.graph,
        sol,
        mapper,
        snap.status,
        performance.now(),
        st.truckLocations,
        st.simulateLiveMovement,
        currentProgress,
        st.fleetPlaying
      );
      const depotLatLng = nodes[0]
        ? worldToLatLng(nodes[0].x, nodes[0].y, snap.scenarioId, snap.graph.geoBounds)
        : [17.7041, 83.2976];
      for (const tp of trucks) {
        if (Math.hypot(px - tp.px, py - tp.py) < 16) {
          const route = sol.routes[tp.truckIdx] ?? [];
          const load = route.reduce((s, nid) => s + (nodes[nid]?.demand ?? 0), 0);
          let dist = 0;
          let prev = nodes[0];
          for (const nid of route) {
            const nd = nodes[nid];
            if (!nd) continue;
            dist += Math.hypot(prev.x - nd.x, prev.y - nd.y) * 140;
            prev = nd;
          }
          dist += Math.hypot(prev.x - nodes[0].x, prev.y - nodes[0].y) * 140;
          const estHours =
            dist / Math.max(1, avgSpeedKmh) + (route.length * stopDwellMin) / 60;
          const truckKey = `T${tp.truckIdx + 1}`;
          const liveEntry = st.truckLocations[truckKey];
          const hasCustomOverride =
            liveEntry &&
            (st.simulateLiveMovement ||
              liveEntry.status !== 'At Depot' ||
              Math.abs(liveEntry.lat - depotLatLng[0]) > 0.006 ||
              Math.abs(liveEntry.lng - depotLatLng[1]) > 0.006);
          const [animLat, animLng] = worldToLatLng(
            mapper.toWorldX(tp.px),
            mapper.toWorldY(tp.py),
            snap.scenarioId,
            snap.graph.geoBounds
          );
          const liveLat = hasCustomOverride && liveEntry ? liveEntry.lat : animLat;
          const liveLng = hasCustomOverride && liveEntry ? liveEntry.lng : animLng;
          const isMoving = st.fleetPlaying || st.simulateLiveMovement || snap.status === 'annealing';
          const liveLabel =
            hasCustomOverride && liveEntry
              ? liveEntry.locationLabel
              : isMoving || currentProgress > 0
                ? `${nodes[0]?.label || 'VIZAG-AP CORE'} Corridor`
                : nodes[0]?.label || 'VIZAG-AP CORE';
          const liveStatus =
            hasCustomOverride && liveEntry
              ? liveEntry.status
              : isMoving
                ? 'En Route'
                : currentProgress > 0
                  ? 'Paused'
                  : 'At Depot';
          const nextStopId = route[0];
          const nextStopNode = nextStopId !== undefined ? nodes[nextStopId] : undefined;
          const etaMins = Math.max(4, Math.round((estHours * 60) / Math.max(1, route.length || 1)));
          setSelectedTruckId(tp.truckIdx);
          openTruckDrawer(truckKey);
          setSelectedEntity({
            title: `${truckKey} · TRUCK-${String(tp.truckIdx + 1).padStart(2, '0')}`,
            subtitle: `${liveStatus} · Simulated Telemetry (${sideLabel})`,
            rows: [
              { label: 'Location', value: liveLabel },
              { label: 'Coordinates', value: `${liveLat.toFixed(4)}, ${liveLng.toFixed(4)}` },
              { label: 'Status', value: liveStatus, warn: liveStatus === 'Delayed' },
              { label: 'Load / Capacity', value: `${load}u / ${cap}u`, warn: load > cap },
              {
                label: 'Next Stop',
                value: nextStopNode ? `${nextStopNode.label} (${route.length} stops)` : 'Depot Standby',
              },
              {
                label: 'Est. ETA',
                value: route.length > 0 ? `~${etaMins} min (${dist.toFixed(1)} km)` : 'At Depot',
              },
            ],
          });
          return;
        }
      }

      // 2. Check Warehouse / Depot
      if (nodes[0]) {
        const dx = mapper.toPxX(nodes[0].x);
        const dy = mapper.toPxY(nodes[0].y);
        if (Math.hypot(px - dx, py - dy) < 20) {
          const totalDemand = nodes.slice(1).reduce((s, n) => s + n.demand, 0);
          const activeTrucks = sol.routes.filter((r) => r.length > 0).length;
          setSelectedEntity({
            title: `WAREHOUSE · ${nodes[0].label || 'DEPOT'}`,
            subtitle: sideLabel,
            rows: [
              { label: 'Active Trucks', value: `${activeTrucks} / ${sol.routes.length}` },
              { label: 'Total Outgoing Load', value: `${totalDemand}u` },
              { label: 'Fleet Utilization', value: `${sol.fleetUtilizationPct.toFixed(1)}%` },
              {
                label: 'Capacity Violations',
                value: String(sol.capacityViolations),
                warn: sol.capacityViolations > 0,
              },
            ],
          });
          return;
        }
      }

      // 3. Check Customer Stops
      for (let i = 1; i < nodes.length; i++) {
        const nd = nodes[i];
        const nx = mapper.toPxX(nd.x);
        const ny = mapper.toPxY(nd.y);
        if (Math.hypot(px - nx, py - ny) < 12) {
          const rIdx = sol.routes.findIndex((r) => r.includes(i));
          const seq = rIdx >= 0 ? sol.routes[rIdx].indexOf(i) + 1 : -1;
          setSelectedEntity({
            title: `${nd.label} (Stop #${nd.id})`,
            subtitle: sideLabel,
            rows: [
              { label: 'Demand', value: `${nd.demand}u` },
              { label: 'Priority', value: `P${nd.priority}` },
              {
                label: 'Assigned Truck',
                value: rIdx >= 0 ? `TRUCK-${String(rIdx + 1).padStart(2, '0')}` : 'Unassigned',
              },
              { label: 'Stop Sequence', value: seq > 0 ? `#${seq}` : '—' },
              { label: 'Status', value: snap.status === 'converged' ? 'Scheduled' : 'Pending' },
            ],
          });
          return;
        }
      }
      setSelectedEntity(null);
    }

    // Click inspection for Warehouses in Hub Lattice
    if (
      snap &&
      snap.graph &&
      snap.domain === 'warehouse' &&
      snap.quantumSolution.kind === 'warehouse' &&
      snap.classicalSolution.kind === 'warehouse'
    ) {
      const st = useSimulationStore.getState();
      const mapper = createViewportMapper(
        rect.width,
        rect.height,
        24,
        24,
        st.hubZoom,
        st.hubPan.x,
        st.hubPan.y
      );
      const isClassicalSide =
        st.comparisonMode === 'classical'
          ? true
          : st.comparisonMode === 'quantum'
            ? false
            : px < (phaseCurtain / 100) * rect.width;
      const sol = isClassicalSide ? snap.classicalSolution : snap.quantumSolution;
      const sideLabel = isClassicalSide ? 'Classical Heuristic' : 'Quantum-Inspired SQA';

      for (let hId = 0; hId < snap.graph.candidateHubs.length; hId++) {
        const hub = snap.graph.candidateHubs[hId];
        const hx = mapper.toPxX(hub.x);
        const hy = mapper.toPxY(hub.y);
        if (Math.hypot(px - hx, py - hy) < 22) {
          const disabled = isHubDisabled(hub, snap.graph.disruptions);
          const load = sol.hubLoads[hId] ?? 0;
          const cap = Math.max(1, sol.hubCapacities[hId] ?? hub.capacity);
          const remaining = cap - load;
          const utilPct = (load / cap) * 100;
          const assignedCustomers = snap.graph.nodes
            .slice(1)
            .filter((nd) => sol.assignments[nd.id] === hId);
          setSelectedHubId(hId);
          setSelectedEntity({
            title: `${hub.label} (H${String(hId + 1).padStart(2, '0')})`,
            subtitle: disabled ? 'OFFLINE / OUTAGE' : sideLabel,
            rows: [
              { label: 'Load / Capacity', value: `${load}u / ${cap}u`, warn: utilPct > 95 },
              { label: 'Remaining Cap', value: `${remaining}u`, warn: remaining < 0 },
              { label: 'Utilization', value: `${utilPct.toFixed(1)}%`, warn: utilPct > 95 },
              { label: 'Assigned Stops', value: String(assignedCustomers.length) },
              {
                label: 'Customers',
                value:
                  assignedCustomers
                    .slice(0, 4)
                    .map((c) => c.label)
                    .join(', ') + (assignedCustomers.length > 4 ? '…' : ''),
              },
            ],
            action: {
              label: disabled ? 'Restore Hub Online' : 'Simulate Hub Outage',
              danger: !disabled,
              onClick: () => {
                toggleHubOutage(hId, hub.x, hub.y, hub.label);
                setSelectedEntity(null);
              },
            },
          });
          return;
        }
      }
      setSelectedEntity(null);
    }

    // Click inspection for Gantt Blocks in Dock & Wave Scheduling
    if (
      snap &&
      snap.graph &&
      snap.domain === 'scheduling' &&
      snap.quantumSolution.kind === 'scheduling' &&
      snap.classicalSolution.kind === 'scheduling'
    ) {
      const st = useSimulationStore.getState();
      const mapper = createViewportMapper(
        rect.width,
        rect.height,
        24,
        24,
        st.hubZoom,
        st.hubPan.x,
        st.hubPan.y
      );
      const showStrip = useSimulationStore.getState().showBifurcationStrip;
      const docks = snap.graph.docks;
      const dockCount = Math.max(1, docks.length);
      const padL = mapper.frameX + 64;
      const padR = rect.width - (rect.width < 520 ? 14 : 30);
      const padT = mapper.frameY + 14;
      const availH = rect.height - padT - mapper.bottomMargin;
      const splitY = showStrip ? padT + availH * 0.72 : rect.height - mapper.bottomMargin;
      const ganttW = Math.max(120, padR - padL);
      const ganttH = Math.max(80, splitY - padT - (showStrip ? 10 : 0));
      const laneH = ganttH / dockCount;
      const maxSlot = 24;

      if (px >= padL && px <= padR && py >= padT && py <= padT + ganttH) {
        const isClassicalSide =
          st.comparisonMode === 'classical'
            ? true
            : st.comparisonMode === 'quantum'
              ? false
              : px < (phaseCurtain / 100) * rect.width;
        const activeSol = isClassicalSide ? snap.classicalSolution : snap.quantumSolution;
        for (const b of activeSol.blocks) {
          const x1 = padL + (b.startSlot / maxSlot) * ganttW;
          const x2 = padL + (b.endSlot / maxSlot) * ganttW;
          const y1 = padT + b.dockId * laneH;
          const y2 = y1 + laneH;
          if (px >= x1 && px <= x2 && py >= y1 && py <= y2) {
            const ship = snap.graph.shipments[b.shipmentId];
            const dockLabel = docks[b.dockId]?.label ?? `DOCK-${b.dockId + 1}`;
            const statusText = b.hasConflict
              ? 'Dock Conflict'
              : b.isTardy
                ? 'Late / Tardy Window'
                : 'Conflict-Free';
            setSelectedEntity({
              title: `TRUCK T${b.shipmentId + 1} · ${ship?.label ?? `WV-${b.shipmentId + 1}`}`,
              subtitle: `${dockLabel} · ${isClassicalSide ? 'Classical' : 'Quantum bSB'}`,
              rows: [
                { label: 'Arrival / Start', value: `${String(b.startSlot).padStart(2, '0')}:00` },
                { label: 'Loading Duration', value: `${b.endSlot - b.startSlot}h` },
                { label: 'Departure', value: `${String(b.endSlot).padStart(2, '0')}:00` },
                {
                  label: 'Time Window',
                  value: ship
                    ? `${String(ship.earliestStart).padStart(2, '0')}h–${String(ship.dueTime).padStart(2, '0')}h`
                    : '—',
                },
                { label: 'Schedule Health', value: statusText, warn: b.hasConflict || b.isTardy },
              ],
            });
            return;
          }
        }
      }
      setSelectedEntity(null);
    }

    // Tap inspection for touch / click when not armed
    const hit = findHoverTarget(
      px,
      py,
      rect.width,
      rect.height,
      snap
    );
    hoverRef.current = hit;
    setHoverInfo(hit);
  };

  // Clamped tooltip position inside stage bounds
  const cardW = 202;
  const cardH = 68;
  const stageW = sizeRef.current.width;
  const stageH = sizeRef.current.height;
  const tooltipLeft = hoverInfo
    ? Math.max(12, Math.min(hoverInfo.px + 14, stageW - cardW - 12))
    : 12;
  const tooltipTop = hoverInfo
    ? Math.max(52, Math.min(hoverInfo.py + 14, stageH - cardH - 110))
    : 52;

  return (
    <main
      ref={stageRef}
      onPointerDown={(e) => {
        const st = useSimulationStore.getState();
        if (!armedChaosTool && st.domain === 'warehouse' && st.hubZoom > 1) {
          panDragRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            origPanX: st.hubPan.x,
            origPanY: st.hubPan.y,
            moved: false,
          };
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={() => {
        draggingRef.current = false;
        panDragRef.current.active = false;
        setIsDraggingCurtain(false);
      }}
      onPointerLeave={() => {
        draggingRef.current = false;
        panDragRef.current.active = false;
        setIsDraggingCurtain(false);
        pointerRef.current.inside = false;
        hoverRef.current = null;
        setHoverInfo(null);
      }}
      onWheel={(e) => {
        const st = useSimulationStore.getState();
        if (st.domain !== 'warehouse') return;
        const delta = e.deltaY < 0 ? 0.15 : -0.15;
        setHubZoom(st.hubZoom + delta);
      }}
      onClick={handleStageClick}
      className={cn(
        'relative flex-1 min-w-0 h-full overflow-hidden bg-[var(--bg-canvas)] select-none',
        armedChaosTool
          ? 'cursor-crosshair'
          : domain === 'warehouse' && hubZoom > 1
            ? 'cursor-grab active:cursor-grabbing'
            : 'cursor-default'
      )}
    >
      {/* Full-Bleed HiDPI Canvas */}
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Slim Non-Blocking Armed Chaos Pill */}
      {armedChaosTool && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 rounded-md border border-[var(--accent-disruption)] bg-[var(--bg-surface)] px-3 py-1.5 shadow-sm">
          <span className="font-mono text-[10px] font-semibold tracking-[0.04em] text-[var(--accent-classical)] whitespace-nowrap">
            TAP MAP TO DROP [{ARMED_SHORT_NAMES[armedChaosTool]}]
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleChaosTool(null);
            }}
            className="font-mono text-[10px] font-bold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline cursor-pointer"
          >
            CANCEL
          </button>
        </div>
      )}

      {/* Split Mode Corner Badges + Butter-Smooth Phase Curtain Handle */}
      {comparisonMode === 'split' && (
        <>
          <div className="pointer-events-none absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="font-mono text-[10px] font-bold tracking-[0.06em] text-amber-300">
              CLASSICAL
            </span>
          </div>
          <div className="pointer-events-none absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded border border-teal-400/40 bg-teal-500/15 px-2.5 py-1 backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
            <span className="font-mono text-[10px] font-bold tracking-[0.06em] text-teal-300">
              QUANTUM
            </span>
          </div>
          <div
            role="slider"
            aria-label="Phase Curtain Comparison Slider"
            aria-valuemin={5}
            aria-valuemax={95}
            aria-valuenow={Math.round(phaseCurtain)}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setPhaseCurtain(phaseCurtain - 2);
              if (e.key === 'ArrowRight') setPhaseCurtain(phaseCurtain + 2);
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingRef.current = true;
              setIsDraggingCurtain(true);
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              e.stopPropagation();
              updateCurtainFromClientX(e.clientX);
            }}
            onPointerUp={(e) => {
              draggingRef.current = false;
              setIsDraggingCurtain(false);
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            onPointerCancel={() => {
              draggingRef.current = false;
              setIsDraggingCurtain(false);
            }}
            style={{ left: `${phaseCurtain}%`, touchAction: 'none' }}
            className="absolute top-0 bottom-0 z-25 -translate-x-1/2 flex items-center justify-center w-12 cursor-ew-resize group focus:outline-none touch-none select-none"
          >
            <div className="h-full w-[1.5px] bg-[var(--ink-primary)]/70 group-hover:bg-[var(--accent-quantum)] transition-colors" />
            <div
              className={cn(
                'absolute flex h-10 w-6 items-center justify-center rounded-full border border-[var(--ink-primary)]/80 bg-[var(--bg-surface)]/95 shadow-md backdrop-blur-sm transition-transform duration-150 group-hover:border-[var(--accent-quantum)]',
                isDraggingCurtain && 'scale-[1.08] border-[var(--accent-quantum)]'
              )}
            >
              <GripVertical className="h-3.5 w-3.5 text-[var(--ink-primary)]" />
            </div>
          </div>
        </>
      )}

      {/* Clamped Hover / Tap Reticle Inspector Floating Card */}
      {hoverInfo && !armedChaosTool && !selectedEntity && (
        <div
          style={{ left: tooltipLeft, top: tooltipTop }}
          className="pointer-events-none absolute z-35 w-[202px] rounded-lg border border-[var(--ink-primary)]/80 bg-[var(--bg-surface)]/95 p-2 shadow-lg backdrop-blur-md"
        >
          <div className="font-mono text-[10px] font-semibold text-[var(--ink-primary)] truncate">
            {hoverInfo.title}
          </div>
          <div className="mt-1 font-tabular text-[10px] text-[var(--accent-classical)] truncate">
            {hoverInfo.classicalLine}
          </div>
          <div className="font-tabular text-[10px] text-[var(--accent-quantum)] truncate">
            {hoverInfo.quantumLine}
          </div>
        </div>
      )}

      {/* Clickable Warehouse / Truck / Customer Detail Card */}
      {selectedEntity && !armedChaosTool && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-3 right-3 z-40 w-[256px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 shadow-lg space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-[12px] font-semibold text-[var(--ink-primary)] truncate">
                {selectedEntity.title}
              </div>
              <div className="font-mono text-[10px] text-[var(--ink-secondary)] truncate">
                {selectedEntity.subtitle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedEntity(null)}
              className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              aria-label="Close Entity Inspector"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-1 border-t border-[var(--border-hairline)] pt-2">
            {selectedEntity.rows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-2 font-tabular text-[11px]"
              >
                <span className="text-[var(--ink-secondary)]">{row.label}</span>
                <span
                  className={
                    row.warn
                      ? 'font-semibold text-[var(--accent-disruption)]'
                      : 'font-medium text-[var(--ink-primary)]'
                  }
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
          {selectedEntity.action && (
            <button
              type="button"
              onClick={selectedEntity.action.onClick}
              className={cn(
                'w-full h-7 rounded font-mono text-[11px] font-medium border transition-colors cursor-pointer',
                selectedEntity.action.danger
                  ? 'border-[var(--accent-disruption)]/60 bg-[var(--accent-disruption)]/10 text-[var(--accent-disruption)] hover:bg-[var(--accent-disruption)]/20'
                  : 'border-[var(--accent-ground)]/60 bg-[var(--accent-ground)]/10 text-[var(--accent-ground)] hover:bg-[var(--accent-ground)]/20'
              )}
            >
              {selectedEntity.action.label}
            </button>
          )}
        </div>
      )}
    </main>
  );
}
