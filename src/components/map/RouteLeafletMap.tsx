import { useCallback, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  getCorridorBounds,
  latLngToWorld,
  worldRadiusToMeters,
  worldToLatLng,
} from '@/engine/geoProjection';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import {
  createCustomerIcon,
  createDisruptionIcon,
  createTruckIcon,
  createWarehouseIcon,
} from './leafletIcons';

interface SingleMapPaneProps {
  mode: 'classical' | 'quantum';
  label: string;
  onMapInstance?: (map: L.Map | null) => void;
  onSyncMove?: (center: L.LatLng, zoom: number) => void;
}

function distKm(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by) * 140;
}

function SingleRouteMapPane({
  mode,
  label,
  onMapInstance,
  onSyncMove,
}: SingleMapPaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const truckLayerRef = useRef<L.LayerGroup | null>(null);
  const truckMarkersRef = useRef<
    Array<{ marker: L.Marker; path: Array<[number, number]>; hasLivePos: boolean }>
  >([]);
  const truckProgressRef = useRef(0);
  const prevScenarioRef = useRef('');
  const prevBoundsKeyRef = useRef('');

  const {
    scenario,
    selectedTruckId,
    hiddenTruckIds,
    showGhosts,
    armedChaosTool,
    detonateChaos,
    disruptions,
    status,
    avgSpeedKmh,
    stopDwellMin,
    truckLocations,
    simulateLiveMovement,
  } = useSimulationStore();

  const stateRef = useRef({
    mode,
    selectedTruckId,
    hiddenTruckIds,
    showGhosts,
    armedChaosTool,
    detonateChaos,
    scenarioId: scenario.id,
    status,
    avgSpeedKmh,
    stopDwellMin,
    truckLocations,
    simulateLiveMovement,
  });
  stateRef.current = {
    mode,
    selectedTruckId,
    hiddenTruckIds,
    showGhosts,
    armedChaosTool,
    detonateChaos,
    scenarioId: scenario.id,
    status,
    avgSpeedKmh,
    stopDwellMin,
    truckLocations,
    simulateLiveMovement,
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const bounds = getCorridorBounds(useSimulationStore.getState().scenario.id);
    const map = L.map(el, {
      center: bounds.center,
      zoom: bounds.zoom,
      zoomControl: false,
      attributionControl: true,
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const lg = L.layerGroup().addTo(map);
    const tg = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = lg;
    truckLayerRef.current = tg;
    onMapInstance?.(map);

    const handleClick = (e: L.LeafletMouseEvent) => {
      const st = stateRef.current;
      if (!st.armedChaosTool) return;
      const customBounds = annealWorkerClient.getLatestSnapshot()?.graph?.geoBounds;
      const [wx, wy] = latLngToWorld(
        e.latlng.lat,
        e.latlng.lng,
        st.scenarioId,
        customBounds
      );
      st.detonateChaos(wx, wy);
    };
    const handleMove = () => {
      onSyncMove?.(map.getCenter(), map.getZoom());
    };

    map.on('click', handleClick);
    map.on('moveend', handleMove);
    map.on('zoomend', handleMove);

    return () => {
      map.off('click', handleClick);
      map.off('moveend', handleMove);
      map.off('zoomend', handleMove);
      onMapInstance?.(null);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      truckLayerRef.current = null;
    };
  }, [onMapInstance, onSyncMove]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (prevScenarioRef.current !== scenario.id) {
      prevScenarioRef.current = scenario.id;
      const b = getCorridorBounds(scenario.id);
      map.setView(b.center, b.zoom, { animate: false });
    }
  }, [scenario.id]);

  useEffect(() => {
    const renderSnapshot = (snap: WorkerSnapshot | null) => {
      const lg = layerGroupRef.current;
      const tg = truckLayerRef.current;
      if (!lg || !tg || !snap || !snap.graph) return;

      lg.clearLayers();
      tg.clearLayers();
      truckMarkersRef.current = [];

      const st = stateRef.current;
      const sid = snap.scenarioId;
      const { graph, classicalSolution, quantumSolution } = snap;
      const gb = graph.geoBounds;
      const nodes = graph.nodes;
      if (nodes.length === 0) return;

      const boundsKey = gb
        ? `${gb.minLat.toFixed(4)}:${gb.maxLat.toFixed(4)}:${gb.minLng.toFixed(4)}:${gb.maxLng.toFixed(4)}`
        : `demo:${sid}`;
      if (prevBoundsKeyRef.current !== boundsKey) {
        prevBoundsKeyRef.current = boundsKey;
        const map = mapRef.current;
        if (map && gb) {
          const sw = worldToLatLng(0.12, 0.88, sid, gb);
          const ne = worldToLatLng(0.88, 0.12, sid, gb);
          const inAndhraPradesh =
            sw[0] >= 15.5 && ne[0] <= 19.2 && sw[1] >= 79.5 && ne[1] <= 84.8;
          if (inAndhraPradesh) {
            map.setView([17.7041, 83.2976], 8, { animate: false });
          } else {
            map.fitBounds([sw, ne], { padding: [24, 24], animate: false });
          }
        }
      }

      // Disruptions
      for (const d of graph.disruptions) {
        const [dLat, dLng] = worldToLatLng(
          d.x > 1 ? d.x / 100 : d.x,
          d.y > 1 ? d.y / 100 : d.y,
          sid,
          gb
        );
        L.circle([dLat, dLng], {
          radius: worldRadiusToMeters(d.radius ?? 0.11, sid, gb),
          color: '#EF4444',
          weight: 1.5,
          dashArray: '5 4',
          fillColor: '#EF4444',
          fillOpacity: 0.14,
        }).addTo(lg);
        L.marker([dLat, dLng], { icon: createDisruptionIcon(d.label) })
          .bindPopup(`<div><strong>${d.label}</strong><br/>Status: Active Disruption</div>`)
          .addTo(lg);
      }

      if (
        snap.domain === 'routing' &&
        classicalSolution.kind === 'routing' &&
        quantumSolution.kind === 'routing'
      ) {
        const isClassical = st.mode === 'classical';
        const sol = isClassical ? classicalSolution : quantumSolution;
        const depot = nodes[0];
        const depotLatLng = worldToLatLng(depot.x, depot.y, sid, gb);
        const routeColor = isClassical ? '#F97316' : '#3B82F6';
        const cap = sol.vehicleCapacity ?? 120;

        if (!isClassical && st.showGhosts && sol.replicaGhosts.length > 0) {
          for (const ghostRoutes of sol.replicaGhosts.slice(0, 2)) {
            for (const route of ghostRoutes) {
              if (route.length === 0) continue;
              const pts: [number, number][] = [
                depotLatLng,
                ...route
                  .map((nid) => nodes[nid])
                  .filter(Boolean)
                  .map((nd) => worldToLatLng(nd.x, nd.y, sid, gb)),
                depotLatLng,
              ];
              L.polyline(pts, {
                color: '#3B82F6',
                weight: 1,
                opacity: 0.2,
                dashArray: '3 4',
              }).addTo(lg);
            }
          }
        }

        const selectedStopMap = new Map<number, number>();
        const nodeToTruckMap = new Map<number, { truckNum: number; stopSeq: number }>();

        sol.routes.forEach((route, rIdx) => {
          const truckNum = rIdx + 1;
          route.forEach((nid, sIdx) => {
            nodeToTruckMap.set(nid, { truckNum, stopSeq: sIdx + 1 });
            if (st.selectedTruckId === rIdx) {
              selectedStopMap.set(nid, sIdx + 1);
            }
          });

          if (st.hiddenTruckIds.includes(rIdx) || route.length === 0) return;

          const pts: [number, number][] = [depotLatLng];
          let routeLoad = 0;
          let routeDist = 0;
          let prevNd = depot;

          for (const nid of route) {
            const nd = nodes[nid];
            if (!nd) continue;
            pts.push(worldToLatLng(nd.x, nd.y, sid, gb));
            routeLoad += nd.demand;
            routeDist += distKm(prevNd.x, prevNd.y, nd.x, nd.y);
            prevNd = nd;
          }
          routeDist += distKm(prevNd.x, prevNd.y, depot.x, depot.y);
          pts.push(depotLatLng);

          const isSelected = st.selectedTruckId === rIdx;
          const dimOthers = st.selectedTruckId !== null && !isSelected;

          L.polyline(pts, {
            color: routeColor,
            weight: isSelected ? 4 : 2.2,
            opacity: dimOthers ? 0.2 : isSelected ? 1 : 0.85,
          }).addTo(lg);

          const truckKey = `T${truckNum}`;
          const liveEntry = st.truckLocations[truckKey];
          const tIdx =
            snap.status === 'idle'
              ? 0
              : Math.min(pts.length - 1, Math.floor(truckProgressRef.current * (pts.length - 1)));
          const truckPos: [number, number] = liveEntry
            ? [liveEntry.lat, liveEntry.lng]
            : pts[tIdx] ?? depotLatLng;
          const remaining = cap - routeLoad;
          const estHours =
            routeDist / Math.max(1, st.avgSpeedKmh) +
            (route.length * st.stopDwellMin) / 60;
          const liveStatus =
            liveEntry?.status ??
            (snap.status === 'idle' ? 'At Depot' : 'En Route');
          const liveLabel =
            liveEntry?.locationLabel ?? (depot.label || 'VIZAG-AP CORE');
          const nextStopId = route[0];
          const nextStopLabel =
            nextStopId !== undefined && nodes[nextStopId]
              ? nodes[nextStopId].label
              : 'Depot Standby';
          const etaMins = Math.max(
            4,
            Math.round((estHours * 60) / Math.max(1, route.length || 1))
          );
          const statusColor =
            liveStatus === 'Delayed'
              ? '#F59E0B'
              : liveStatus === 'Loading'
                ? '#3B82F6'
                : liveStatus === 'At Depot'
                  ? '#94A3B8'
                  : '#10B981';

          const marker = L.marker(truckPos, {
            icon: createTruckIcon(truckNum, isSelected, routeLoad > cap, liveStatus),
            zIndexOffset: isSelected ? 600 : 300,
          })
            .bindPopup(
              `<div style="min-width:210px;line-height:1.45;font-family:'JetBrains Mono',monospace;font-size:11px;">
                <div style="font-weight:700;margin-bottom:4px;">${truckKey} · TRUCK-${String(truckNum).padStart(2, '0')} (${isClassical ? 'Classical' : 'Quantum'})</div>
                <div>Location: <b>${liveLabel}</b></div>
                <div>Coords: <b>${truckPos[0].toFixed(4)}, ${truckPos[1].toFixed(4)}</b></div>
                <div>Status: <b style="color:${statusColor}">${liveStatus}</b></div>
                <div>Load / Cap: <b>${routeLoad}u / ${cap}u</b> (Rem: <b style="color:${remaining < 0 ? '#EF4444' : '#10B981'}">${remaining}u</b>)</div>
                <div>Next Stop: <b>${nextStopLabel}</b> (${route.length} stops)</div>
                <div>Est. ETA: <b>${route.length > 0 ? `~${etaMins} min · ${routeDist.toFixed(1)} km` : 'At Depot'}</b></div>
                <div style="margin-top:4px;color:#94A3B8;font-size:10px;">${st.simulateLiveMovement ? 'Simulated Telemetry Active' : 'Shared Fleet Telemetry'}</div>
              </div>`
            )
            .addTo(tg);

          truckMarkersRef.current.push({
            marker,
            path: pts,
            hasLivePos: Boolean(liveEntry),
          });
        });

        for (let i = 1; i < nodes.length; i++) {
          const nd = nodes[i];
          const [lat, lng] = worldToLatLng(nd.x, nd.y, sid, gb);
          const assignment = nodeToTruckMap.get(i);
          const stopNum = selectedStopMap.get(i) ?? null;

          L.marker([lat, lng], {
            icon: createCustomerIcon(stopNum, nd.priority, stopNum !== null),
          })
            .bindPopup(
              `<div style="min-width:170px;line-height:1.45;font-family:'JetBrains Mono',monospace;font-size:11px;">
                <div style="font-weight:700;margin-bottom:4px;">${nd.label} (ID #${nd.id})</div>
                <div>Demand: <b>${nd.demand}u</b> · Priority: <b>P${nd.priority}</b></div>
                <div>Assigned: <b>${assignment ? `TRUCK-${String(assignment.truckNum).padStart(2, '0')}` : 'Unassigned'}</b></div>
                <div>Stop Seq: <b>${assignment ? `#${assignment.stopSeq}` : '—'}</b></div>
                <div>Status: <b>${snap.status === 'converged' ? 'Scheduled' : 'Pending'}</b></div>
              </div>`
            )
            .addTo(lg);
        }

        const activeVehicles = sol.routes.filter((r) => r.length > 0).length;
        const totalLoad = nodes.slice(1).reduce((acc, n) => acc + n.demand, 0);
        L.marker(depotLatLng, {
          icon: createWarehouseIcon(depot.label || 'DEPOT'),
          zIndexOffset: 500,
        })
          .bindPopup(
            `<div style="min-width:190px;line-height:1.45;font-family:'JetBrains Mono',monospace;font-size:11px;">
              <div style="font-weight:700;margin-bottom:4px;">WAREHOUSE · ${depot.label}</div>
              <div>Demo Coords: <b>${depotLatLng[0].toFixed(4)}, ${depotLatLng[1].toFixed(4)}</b></div>
              <div>Active Fleet: <b>${activeVehicles} trucks</b></div>
              <div>Outgoing Load: <b>${totalLoad}u</b></div>
              <div>Fleet Util: <b>${sol.fleetUtilizationPct.toFixed(1)}%</b></div>
            </div>`
          )
          .addTo(lg);
      }
    };

    renderSnapshot(annealWorkerClient.getLatestSnapshot());
    return annealWorkerClient.subscribe(renderSnapshot);
  }, [
    mode,
    selectedTruckId,
    hiddenTruckIds,
    showGhosts,
    disruptions,
    avgSpeedKmh,
    stopDwellMin,
    truckLocations,
    simulateLiveMovement,
  ]);

  useEffect(() => {
    let raf = 0;
    let lastTime = performance.now();

    const stepTrucks = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const st = stateRef.current;
      if (st.status === 'annealing' || st.status === 'converged') {
        truckProgressRef.current = (truckProgressRef.current + dt * 0.12) % 1;
        const t = truckProgressRef.current;
        for (const item of truckMarkersRef.current) {
          if (item.hasLivePos) continue;
          const pts = item.path;
          if (pts.length < 2) continue;
          const scaled = t * (pts.length - 1);
          const idx = Math.min(pts.length - 2, Math.floor(scaled));
          const frac = scaled - idx;
          const p0 = pts[idx];
          const p1 = pts[idx + 1];
          if (!p0 || !p1) continue;
          item.marker.setLatLng([
            p0[0] + (p1[0] - p0[0]) * frac,
            p0[1] + (p1[1] - p0[1]) * frac,
          ]);
        }
      }
      raf = requestAnimationFrame(stepTrucks);
    };

    raf = requestAnimationFrame(stepTrucks);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={containerRef}
        className={`w-full h-full ${armedChaosTool ? 'cursor-crosshair' : ''}`}
      />
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-[450] flex items-center gap-1.5">
        <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-primary)] shadow-xs">
          {label}
        </span>
        <span className="hidden sm:inline rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-2 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)] shadow-xs">
          Demo Corridor Coordinates · Simulated Movement
        </span>
      </div>
    </div>
  );
}

export function RouteLeafletMap() {
  const comparisonMode = useSimulationStore((s) => s.comparisonMode);
  const viewMode = comparisonMode;

  const classicalRef = useRef<L.Map | null>(null);
  const quantumRef = useRef<L.Map | null>(null);
  const syncingRef = useRef(false);

  const setClassicalMap = useCallback((m: L.Map | null) => {
    classicalRef.current = m;
  }, []);
  const setQuantumMap = useCallback((m: L.Map | null) => {
    quantumRef.current = m;
  }, []);

  const syncFromClassical = useCallback((center: L.LatLng, zoom: number) => {
    if (syncingRef.current || !quantumRef.current) return;
    syncingRef.current = true;
    quantumRef.current.setView(center, zoom, { animate: false });
    requestAnimationFrame(() => {
      syncingRef.current = false;
    });
  }, []);

  const syncFromQuantum = useCallback((center: L.LatLng, zoom: number) => {
    if (syncingRef.current || !classicalRef.current) return;
    syncingRef.current = true;
    classicalRef.current.setView(center, zoom, { animate: false });
    requestAnimationFrame(() => {
      syncingRef.current = false;
    });
  }, []);

  if (viewMode === 'split') {
    return (
      <div className="relative w-full h-full grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border-hairline)]">
        <div className="pointer-events-none absolute top-2.5 right-[51%] z-[460] hidden md:inline-flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 backdrop-blur-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          <span className="font-mono text-[9px] font-bold tracking-[0.06em] text-amber-300">
            CLASSICAL
          </span>
        </div>
        <div className="pointer-events-none absolute top-2.5 right-2.5 z-[460] inline-flex items-center gap-1.5 rounded border border-teal-400/40 bg-teal-500/15 px-2 py-0.5 backdrop-blur-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
          <span className="font-mono text-[9px] font-bold tracking-[0.06em] text-teal-300">
            QUANTUM
          </span>
        </div>
        <SingleRouteMapPane
          mode="classical"
          label="Classical Heuristic"
          onMapInstance={setClassicalMap}
          onSyncMove={syncFromClassical}
        />
        <SingleRouteMapPane
          mode="quantum"
          label="Quantum-Inspired SQA"
          onMapInstance={setQuantumMap}
          onSyncMove={syncFromQuantum}
        />
      </div>
    );
  }

  return (
    <SingleRouteMapPane
      mode={viewMode === 'classical' ? 'classical' : 'quantum'}
      label={viewMode === 'classical' ? 'Classical Heuristic' : 'Quantum-Inspired SQA'}
    />
  );
}
