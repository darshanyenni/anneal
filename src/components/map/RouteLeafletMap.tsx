import { useCallback, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  getCorridorBounds,
  latLngToWorld,
  worldRadiusToMeters,
  worldToLatLng,
} from '@/engine/geoProjection';
import { annealWorkerClient } from '@/engine/workerClient';
import {
  computeBearingDeg,
  getSharedFleetProgress,
  peekSharedFleetProgress,
  useSimulationStore,
} from '@/store/useSimulationStore';
import type { TruckLiveStatus, WorkerSnapshot } from '@/types/simulation';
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

function interpolatePathState(
  pts: Array<[number, number]>,
  t: number
): { pos: [number, number]; headingDeg: number } {
  if (pts.length === 0) return { pos: [17.7041, 83.2976], headingDeg: 0 };
  if (pts.length === 1) return { pos: pts[0], headingDeg: 0 };
  const clampedT = ((t % 1) + 1) % 1;
  const scaled = clampedT * (pts.length - 1);
  const idx = Math.min(pts.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const p0 = pts[idx];
  const p1 = pts[idx + 1];
  const pos: [number, number] = [
    p0[0] + (p1[0] - p0[0]) * frac,
    p0[1] + (p1[1] - p0[1]) * frac,
  ];
  return {
    pos,
    headingDeg: computeBearingDeg(p0[0], p0[1], p1[0], p1[1]),
  };
}

function buildTruckPopupHtml(params: {
  truckKey: string;
  truckNum: number;
  isClassical: boolean;
  liveLabel: string;
  pos: [number, number];
  liveStatus: string;
  routeLoad: number;
  cap: number;
  nextStopLabel: string;
  stopCount: number;
  etaMins: number;
  routeDist: number;
  telemetryBadge: string;
}): string {
  const remaining = params.cap - params.routeLoad;
  const statusColor =
    params.liveStatus === 'Delayed'
      ? '#F59E0B'
      : params.liveStatus === 'Loading'
        ? '#3B82F6'
        : params.liveStatus === 'At Depot' || params.liveStatus === 'Paused'
          ? '#94A3B8'
          : '#10B981';

  return `<div style="min-width:215px;line-height:1.45;font-family:'JetBrains Mono',monospace;font-size:11px;">
    <div style="font-weight:700;margin-bottom:4px;">${params.truckKey} · TRUCK-${String(params.truckNum).padStart(2, '0')} (${params.isClassical ? 'Classical' : 'Quantum'})</div>
    <div>Location: <b>${params.liveLabel}</b></div>
    <div>Coords: <b>${params.pos[0].toFixed(4)}, ${params.pos[1].toFixed(4)}</b></div>
    <div>Status: <b style="color:${statusColor}">${params.liveStatus}</b></div>
    <div>Load / Cap: <b>${params.routeLoad}u / ${params.cap}u</b> (Rem: <b style="color:${remaining < 0 ? '#EF4444' : '#10B981'}">${remaining}u</b>)</div>
    <div>Next Stop: <b>${params.nextStopLabel}</b> (${params.stopCount} stops)</div>
    <div>Est. ETA: <b>${params.stopCount > 0 ? `~${params.etaMins} min · ${params.routeDist.toFixed(1)} km` : 'At Depot'}</b></div>
    <div style="margin-top:4px;color:#94A3B8;font-size:10px;">${params.telemetryBadge}</div>
  </div>`;
}

interface TruckMarkerRecord {
  truckIdx: number;
  truckNum: number;
  truckKey: string;
  marker: L.Marker;
  path: Array<[number, number]>;
  centerLatLng: [number, number];
  depotLatLng: [number, number];
  depotLabel: string;
  routeLoad: number;
  cap: number;
  routeDist: number;
  etaMins: number;
  nextStopLabel: string;
  stopCount: number;
  isClassical: boolean;
  isSelected: boolean;
  lastIconKey: string;
  lastPopupKey: string;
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
  const truckMarkersRef = useRef<TruckMarkerRecord[]>([]);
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
    fleetPlaying,
    avgSpeedKmh,
    stopDwellMin,
    truckLocations,
    simulateLiveMovement,
    openTruckDrawer,
    focusedTruckId,
    focusedTruckNonce,
    cameraFollowTruckId,
  } = useSimulationStore();

  const iconCache = useMemo(() => new Map<string, L.DivIcon>(), []);
  const getMemoTruckIcon = useCallback(
    (
      truckNum: number,
      selected: boolean,
      overloaded: boolean,
      liveStatus?: TruckLiveStatus,
      headingDeg = 0
    ): L.DivIcon => {
      const qHeading = ((Math.round(headingDeg / 15) * 15) % 360 + 360) % 360;
      const key = `${truckNum}-${selected ? 1 : 0}-${overloaded ? 1 : 0}-${liveStatus ?? 'default'}-${qHeading}`;
      let icon = iconCache.get(key);
      if (!icon) {
        icon = createTruckIcon(truckNum, selected, overloaded, liveStatus, qHeading);
        iconCache.set(key, icon);
      }
      return icon;
    },
    [iconCache]
  );

  const stateRef = useRef({
    mode,
    selectedTruckId,
    hiddenTruckIds,
    showGhosts,
    armedChaosTool,
    detonateChaos,
    scenarioId: scenario.id,
    status,
    fleetPlaying,
    avgSpeedKmh,
    stopDwellMin,
    truckLocations,
    simulateLiveMovement,
    openTruckDrawer,
    cameraFollowTruckId,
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
    fleetPlaying,
    avgSpeedKmh,
    stopDwellMin,
    truckLocations,
    simulateLiveMovement,
    openTruckDrawer,
    cameraFollowTruckId,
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
          const currentProgress = peekSharedFleetProgress();
          const hasValidCoords =
            liveEntry && Number.isFinite(liveEntry.lat) && Number.isFinite(liveEntry.lng);
          const hasCustomOverride =
            Boolean(
              hasValidCoords &&
                liveEntry &&
                (st.simulateLiveMovement ||
                  liveEntry.status !== 'At Depot' ||
                  Math.abs(liveEntry.lat - depotLatLng[0]) > 0.006 ||
                  Math.abs(liveEntry.lng - depotLatLng[1]) > 0.006)
            );
          const isAtResetDepot =
            !st.fleetPlaying && snap.status === 'idle' && currentProgress === 0;
          const depotSpreadAngle = (rIdx / Math.max(1, sol.routes.length)) * Math.PI * 2;
          const bSpan = gb ? gb.maxLat - gb.minLat : 1.85;
          const depotSpreadRadius = Math.max(0.035, bSpan * 0.03);
          const depotRingPos: [number, number] = [
            depotLatLng[0] + Math.cos(depotSpreadAngle) * depotSpreadRadius,
            depotLatLng[1] + Math.sin(depotSpreadAngle) * depotSpreadRadius,
          ];
          const t = ((currentProgress + rIdx * 0.13) % 1 + 1) % 1;
          const interp = interpolatePathState(pts, t);
          const truckPos: [number, number] =
            hasCustomOverride && liveEntry
              ? [liveEntry.lat, liveEntry.lng]
              : isAtResetDepot
                ? depotRingPos
                : interp.pos;
          const headingDeg =
            hasCustomOverride && liveEntry
              ? liveEntry.headingDeg
              : isAtResetDepot
                ? (depotSpreadAngle * 180) / Math.PI
                : interp.headingDeg;

          const estHours =
            routeDist / Math.max(1, st.avgSpeedKmh) +
            (route.length * st.stopDwellMin) / 60;
          const etaMins = Math.max(
            4,
            Math.round((estHours * 60) / Math.max(1, route.length || 1))
          );
          const nextStopId = route[0];
          const nextStopLabel =
            nextStopId !== undefined && nodes[nextStopId]
              ? nodes[nextStopId].label
              : 'Depot Standby';
          const isMoving =
            st.fleetPlaying || st.simulateLiveMovement || snap.status === 'annealing';
          const iconStatus: TruckLiveStatus =
            hasCustomOverride && liveEntry
              ? liveEntry.status
              : isMoving
                ? 'En Route'
                : 'At Depot';
          const displayStatus =
            hasCustomOverride && liveEntry
              ? liveEntry.status
              : isMoving
                ? 'En Route'
                : currentProgress > 0
                  ? 'Paused'
                  : 'At Depot';
          const depotLabel = depot.label || 'VIZAG-AP CORE';
          const liveLabel =
            hasCustomOverride && liveEntry
              ? liveEntry.locationLabel
              : isMoving || currentProgress > 0
                ? `${depotLabel} Corridor`
                : depotLabel;
          const qHeading = ((Math.round(headingDeg / 15) * 15) % 360 + 360) % 360;
          const iconKey = `${truckNum}-${isSelected ? 1 : 0}-${routeLoad > cap ? 1 : 0}-${iconStatus}-${qHeading}`;
          const popupKey = `${liveLabel}|${displayStatus}|${truckPos[0].toFixed(3)},${truckPos[1].toFixed(3)}`;

          const marker = L.marker(truckPos, {
            icon: getMemoTruckIcon(truckNum, isSelected, routeLoad > cap, iconStatus, qHeading),
            zIndexOffset: isSelected ? 600 : 300,
          })
            .on('click', () => {
              stateRef.current.openTruckDrawer(truckKey);
            })
            .bindPopup(
              buildTruckPopupHtml({
                truckKey,
                truckNum,
                isClassical,
                liveLabel,
                pos: truckPos,
                liveStatus: displayStatus,
                routeLoad,
                cap,
                nextStopLabel,
                stopCount: route.length,
                etaMins,
                routeDist,
                telemetryBadge: 'Simulated Telemetry',
              })
            )
            .addTo(tg);

          truckMarkersRef.current.push({
            truckIdx: rIdx,
            truckNum,
            truckKey,
            marker,
            path: pts,
            centerLatLng: depotLatLng,
            depotLatLng: depotRingPos,
            depotLabel,
            routeLoad,
            cap,
            routeDist,
            etaMins,
            nextStopLabel,
            stopCount: route.length,
            isClassical,
            isSelected,
            lastIconKey: iconKey,
            lastPopupKey: popupKey,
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
    getMemoTruckIcon,
  ]);

  useEffect(() => {
    let raf = 0;

    const stepTrucks = (now: number) => {
      const st = stateRef.current;
      const progress = getSharedFleetProgress(now);
      const isAtResetDepot =
        !st.fleetPlaying && st.status === 'idle' && progress === 0;
      const isMoving =
        st.fleetPlaying || st.simulateLiveMovement || st.status === 'annealing';

      for (const item of truckMarkersRef.current) {
        const loc = st.truckLocations[item.truckKey];
        const hasValidCoords =
          loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng);
        const hasCustomOverride = Boolean(
          hasValidCoords &&
            loc &&
            (st.simulateLiveMovement ||
              loc.status !== 'At Depot' ||
              Math.abs(loc.lat - item.centerLatLng[0]) > 0.008 ||
              Math.abs(loc.lng - item.centerLatLng[1]) > 0.008)
        );

        let nextPos: [number, number];
        let headingDeg = 0;
        if (hasCustomOverride && loc) {
          nextPos = [loc.lat, loc.lng];
          headingDeg = loc.headingDeg;
        } else if (isAtResetDepot) {
          nextPos = item.depotLatLng;
          headingDeg = (item.truckIdx * 30) % 360;
        } else {
          const t = ((progress + item.truckIdx * 0.13) % 1 + 1) % 1;
          const interp = interpolatePathState(item.path, t);
          nextPos = interp.pos;
          headingDeg = interp.headingDeg;
        }

        const cur = item.marker.getLatLng();
        if (
          Math.abs(cur.lat - nextPos[0]) > 1e-6 ||
          Math.abs(cur.lng - nextPos[1]) > 1e-6
        ) {
          item.marker.setLatLng(nextPos);
        }

        const iconStatus: TruckLiveStatus =
          hasCustomOverride && loc
            ? loc.status
            : isMoving
              ? 'En Route'
              : 'At Depot';
        const overloaded = item.routeLoad > item.cap;
        const qHeading = ((Math.round(headingDeg / 15) * 15) % 360 + 360) % 360;
        const iconKey = `${item.truckNum}-${item.isSelected ? 1 : 0}-${overloaded ? 1 : 0}-${iconStatus}-${qHeading}`;
        if (item.lastIconKey !== iconKey) {
          item.lastIconKey = iconKey;
          item.marker.setIcon(
            getMemoTruckIcon(item.truckNum, item.isSelected, overloaded, iconStatus, qHeading)
          );
        }

        const displayStatus =
          hasCustomOverride && loc
            ? loc.status
            : isMoving
              ? 'En Route'
              : progress > 0
                ? 'Paused'
                : 'At Depot';
        const liveLabel =
          hasCustomOverride && loc
            ? loc.locationLabel
            : isMoving || progress > 0
              ? `${item.depotLabel} Corridor`
              : item.depotLabel;
        const popupKey = `${liveLabel}|${displayStatus}|${nextPos[0].toFixed(3)},${nextPos[1].toFixed(3)}`;
        if (item.lastPopupKey !== popupKey) {
          item.lastPopupKey = popupKey;
          const popup = item.marker.getPopup();
          if (popup) {
            popup.setContent(
              buildTruckPopupHtml({
                truckKey: item.truckKey,
                truckNum: item.truckNum,
                isClassical: item.isClassical,
                liveLabel,
                pos: nextPos,
                liveStatus: displayStatus,
                routeLoad: item.routeLoad,
                cap: item.cap,
                nextStopLabel: item.nextStopLabel,
                stopCount: item.stopCount,
                etaMins: item.etaMins,
                routeDist: item.routeDist,
                telemetryBadge: 'Simulated Telemetry',
              })
            );
          }
        }

        if (st.cameraFollowTruckId === item.truckKey && mapRef.current) {
          const center = mapRef.current.getCenter();
          if (
            Math.abs(center.lat - nextPos[0]) > 0.002 ||
            Math.abs(center.lng - nextPos[1]) > 0.002
          ) {
            mapRef.current.panTo(nextPos, { animate: false });
          }
        }
      }

      raf = requestAnimationFrame(stepTrucks);
    };

    raf = requestAnimationFrame(stepTrucks);
    return () => cancelAnimationFrame(raf);
  }, [getMemoTruckIcon]);

  useEffect(() => {
    if (!focusedTruckId || focusedTruckNonce === 0 || !mapRef.current) return;
    const rec = truckMarkersRef.current.find((m) => m.truckKey === focusedTruckId);
    if (!rec) return;
    mapRef.current.flyTo(
      rec.marker.getLatLng(),
      Math.max(mapRef.current.getZoom(), 9),
      { duration: 0.55 }
    );
    rec.marker.openPopup();
  }, [focusedTruckId, focusedTruckNonce]);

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
          Demo Corridor Coordinates · Simulated Telemetry
        </span>
      </div>
    </div>
  );
}

export function RouteLeafletMap({
  forceSingleQuantum = false,
}: {
  forceSingleQuantum?: boolean;
} = {}) {
  const comparisonMode = useSimulationStore((s) => s.comparisonMode);
  const viewMode = forceSingleQuantum ? 'quantum' : comparisonMode;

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
