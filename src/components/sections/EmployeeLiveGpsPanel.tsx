import { useEffect, useMemo, useState } from 'react';
import {
  Crosshair,
  LocateFixed,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Truck,
} from 'lucide-react';
import { RouteLeafletMap } from '@/components/map/RouteLeafletMap';
import {
  Truck3DVisual,
  getTruckStatusPalette,
} from '@/components/icons/Truck3DVisual';
import { headingToCardinal } from '@/components/sections/EmployeeTruckCard';
import { worldToLatLng } from '@/engine/geoProjection';
import { annealWorkerClient } from '@/engine/workerClient';
import {
  computeBearingDeg,
  peekSharedFleetProgress,
  useSimulationStore,
} from '@/store/useSimulationStore';

interface EmployeeLiveGpsPanelProps {
  compact?: boolean;
  onExpandMap?: () => void;
}

export function EmployeeLiveGpsPanel({
  compact = false,
  onExpandMap,
}: EmployeeLiveGpsPanelProps) {
  const {
    fleet,
    truckLocations,
    selectedTruckId,
    setSelectedTruckId,
    fleetPlaying,
    simulateLiveMovement,
    playbackSpeed,
    setPlaybackSpeed,
    cameraFollowTruckId,
    setCameraFollowTruckId,
    igniteAnneal,
    pauseAnneal,
    resetSimulation,
    updateTruckLocation,
    openTruckDrawer,
    trackTruckLive,
    scenario,
    avgSpeedKmh,
  } = useSimulationStore();

  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [deviceGpsTrucks, setDeviceGpsTrucks] = useState<Record<string, boolean>>({});
  const [liveTick, setLiveTick] = useState(0);

  const activeIdx =
    selectedTruckId !== null && selectedTruckId >= 0 && selectedTruckId < fleet.length
      ? selectedTruckId
      : 0;
  const activeKey = `T${activeIdx + 1}`;
  const activeVeh = fleet[activeIdx];
  const loc = truckLocations[activeKey];

  const isSimActive = fleetPlaying || simulateLiveMovement;

  useEffect(() => {
    if (!isSimActive) return;
    const id = window.setInterval(() => {
      setLiveTick((t) => (t + 1) % 100000);
    }, 250);
    return () => window.clearInterval(id);
  }, [isSimActive]);

  const liveTelemetry = useMemo(() => {
    void liveTick;
    const workerState = annealWorkerClient.getLatestSnapshot();
    const route =
      workerState?.quantumSolution.kind === 'routing'
        ? workerState.quantumSolution.routes[activeIdx]
        : undefined;
    const progress = isSimActive
      ? peekSharedFleetProgress()
      : loc?.progress ?? 0;

    let lat = loc?.lat ?? 17.7041;
    let lng = loc?.lng ?? 83.2976;
    let headingDeg = loc?.headingDeg ?? 45;
    const totalStops = route?.length ?? 4;
    let currentStopIndex = loc?.currentStopIndex ?? 0;
    let routeDistKm = 18.4;
    let routeLoad = 0;

    if (route && route.length > 0 && workerState?.graph) {
      const nodes = workerState.graph.nodes;
      const gb = workerState.graph.geoBounds;
      const depot = nodes.find((n) => n.isDepot) ?? nodes[0];
      const pts: Array<[number, number]> = [];
      let prevX = depot?.x ?? 0.5;
      let prevY = depot?.y ?? 0.5;
      let distNorm = 0;
      if (depot) {
        pts.push(worldToLatLng(depot.x, depot.y, scenario.id, gb));
      }
      for (const nid of route) {
        const node = nodes[nid];
        if (node) {
          pts.push(worldToLatLng(node.x, node.y, scenario.id, gb));
          routeLoad += node.demand;
          distNorm += Math.hypot(node.x - prevX, node.y - prevY);
          prevX = node.x;
          prevY = node.y;
        }
      }
      if (depot) {
        distNorm += Math.hypot(depot.x - prevX, depot.y - prevY);
        pts.push(worldToLatLng(depot.x, depot.y, scenario.id, gb));
      }
      routeDistKm = Math.max(4, distNorm * 48);

      if (!deviceGpsTrucks[activeKey] && pts.length >= 2) {
        const segCount = pts.length - 1;
        const scaled = Math.min(0.999, Math.max(0, progress)) * segCount;
        const segIdx = Math.min(segCount - 1, Math.floor(scaled));
        const t = scaled - segIdx;
        const [aLat, aLng] = pts[segIdx];
        const [bLat, bLng] = pts[segIdx + 1];
        lat = aLat + (bLat - aLat) * t;
        lng = aLng + (bLng - aLng) * t;
        headingDeg = computeBearingDeg(aLat, aLng, bLat, bLng);
        currentStopIndex = Math.min(totalStops - 1, segIdx);
      }
    }

    const remainingKm = Math.max(0, routeDistKm * (1 - progress));
    const speedKmh = isSimActive
      ? Math.round((avgSpeedKmh || 42) * playbackSpeed)
      : loc?.speedKmh ?? 0;
    const etaMins = Math.max(
      1,
      Math.round((remainingKm / Math.max(18, avgSpeedKmh || 42)) * 60)
    );

    const capacity = activeVeh?.maxCapacity ?? 120;
    const load = routeLoad > 0 ? routeLoad : Math.round(capacity * 0.62);
    const usedPct = Math.min(100, Math.round((load / Math.max(1, capacity)) * 100));
    const unitsLeft = Math.max(0, capacity - load);

    return {
      lat,
      lng,
      headingDeg,
      cardinal: headingToCardinal(headingDeg),
      progress,
      progressPct: Math.round(progress * 100),
      totalStops,
      currentStopIndex,
      remainingKm,
      etaMins,
      speedKmh,
      capacity,
      load,
      usedPct,
      unitsLeft,
      status: loc?.status ?? 'En Route',
      locationLabel: loc?.locationLabel ?? 'VIZAG-AP CORE',
    };
  }, [
    liveTick,
    activeIdx,
    activeKey,
    activeVeh,
    loc,
    isSimActive,
    scenario.id,
    deviceGpsTrucks,
    avgSpeedKmh,
    playbackSpeed,
  ]);

  const palette = getTruckStatusPalette(liveTelemetry.status);
  const isFollowing = cameraFollowTruckId === activeKey;
  const isUsingDeviceGps = !!deviceGpsTrucks[activeKey];

  const handleToggleSim = () => {
    if (fleetPlaying) {
      pauseAnneal();
    } else {
      igniteAnneal();
    }
  };

  const handleReset = () => {
    setCameraFollowTruckId(null);
    setDeviceGpsTrucks({});
    setGeoNotice(null);
    resetSimulation();
  };

  const handleToggleFollow = () => {
    if (isFollowing) {
      setCameraFollowTruckId(null);
    } else {
      setSelectedTruckId(activeIdx);
      setCameraFollowTruckId(activeKey);
      trackTruckLive(activeKey);
    }
  };

  const handleUseDeviceGps = () => {
    if (!('geolocation' in navigator)) {
      setGeoNotice('Device GPS unavailable in this browser — using Simulated GPS.');
      return;
    }
    setGeoNotice('Requesting device GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        updateTruckLocation(activeKey, {
          lat: latitude,
          lng: longitude,
          locationLabel: 'Device GPS Fix',
          status: 'En Route',
        });
        setDeviceGpsTrucks((prev) => ({ ...prev, [activeKey]: true }));
        setGeoNotice(
          `Device GPS locked for ${activeKey} (${latitude.toFixed(4)}, ${longitude.toFixed(4)}).`
        );
      },
      () => {
        setGeoNotice('Device GPS permission denied or unavailable — staying on Simulated GPS.');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference - (liveTelemetry.usedPct / 100) * ringCircumference;

  return (
    <div className="nexus-glass-panel rounded-xl border overflow-hidden flex flex-col">
      {/* Top Playback & GPS Control Bar */}
      <div className="px-3.5 py-2.5 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 bg-[#04081A]/60">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
            <Navigation className="h-3.5 w-3.5 text-[#00D8FF]" />
            <span>LIVE TRUCK GPS</span>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold ${
              isUsingDeviceGps
                ? 'border-[#1E6BFF]/50 bg-[#1E6BFF]/15 text-[#7CB3FF]'
                : 'border-[#00E58F]/45 bg-[#00E58F]/15 text-[#00E58F]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isSimActive ? 'animate-pulse' : ''
              } ${isUsingDeviceGps ? 'bg-[#7CB3FF]' : 'bg-[#00E58F]'}`}
            />
            {isUsingDeviceGps ? 'Device GPS' : 'Simulated GPS'}
          </span>

          <select
            aria-label="Select Truck"
            value={activeIdx}
            onChange={(e) => {
              const nextIdx = Number(e.target.value);
              setSelectedTruckId(nextIdx);
              if (cameraFollowTruckId) {
                setCameraFollowTruckId(`T${nextIdx + 1}`);
              }
            }}
            className="h-7 rounded-lg border border-[var(--border-hairline)] bg-[#0B1434] px-2 font-mono text-[10.5px] text-[var(--ink-primary)] outline-none focus:border-[#00D8FF]"
          >
            {fleet.map((veh, idx) => (
              <option key={veh.id} value={idx}>
                T{idx + 1} · {veh.id}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleSim}
            className={`inline-flex items-center gap-1.5 h-7 rounded-lg px-2.5 font-mono text-[10px] font-semibold cursor-pointer transition-colors ${
              fleetPlaying
                ? 'bg-[#FF8C1A]/20 border border-[#FF8C1A]/50 text-[#FFB366] hover:bg-[#FF8C1A]/30'
                : 'bg-[#1E6BFF] text-white hover:bg-[#1557D6]'
            }`}
          >
            {fleetPlaying ? (
              <>
                <Pause className="h-3 w-3" />
                <span>Live Sim On</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3" />
                <span>Live Sim Off</span>
              </>
            )}
          </button>

          <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[#0B1434] p-0.5">
            {([1, 2] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setPlaybackSpeed(spd)}
                className={`h-6 rounded-md px-2 font-mono text-[10px] font-semibold cursor-pointer transition-colors ${
                  playbackSpeed === spd
                    ? 'bg-[#1E6BFF] text-white'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleToggleFollow}
            className={`inline-flex items-center gap-1 h-7 rounded-lg border px-2.5 font-mono text-[10px] font-semibold cursor-pointer transition-colors ${
              isFollowing
                ? 'border-[#00D8FF]/60 bg-[#00D8FF]/20 text-[#00D8FF]'
                : 'border-[var(--border-hairline)] bg-[#0B1434]/80 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Crosshair className="h-3 w-3" />
            <span>{isFollowing ? 'Following' : 'Track Selected Truck'}</span>
          </button>

          <button
            type="button"
            onClick={handleUseDeviceGps}
            className="inline-flex items-center gap-1 h-7 rounded-lg border border-[var(--border-hairline)] bg-[#0B1434]/80 px-2.5 font-mono text-[10px] text-[var(--ink-secondary)] hover:text-[#00D8FF] hover:border-[#00D8FF]/50 cursor-pointer transition-colors"
          >
            <LocateFixed className="h-3 w-3" />
            <span>Use Device GPS</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset GPS Simulation"
            className="inline-flex items-center gap-1 h-7 rounded-lg border border-[var(--border-hairline)] bg-[#0B1434]/80 px-2 font-mono text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
          </button>

          {onExpandMap && (
            <button
              type="button"
              onClick={onExpandMap}
              className="h-7 rounded-lg border border-[#00D8FF]/40 bg-[#00D8FF]/10 px-2.5 font-mono text-[10px] font-semibold text-[#00D8FF] hover:bg-[#00D8FF]/20 cursor-pointer"
            >
              Full Map
            </button>
          )}
        </div>
      </div>

      {geoNotice && (
        <div className="px-3.5 py-1.5 bg-[#0B1434]/90 border-b border-[var(--border-hairline)] font-mono text-[10px] text-[#00D8FF] flex items-center justify-between gap-2">
          <span>{geoNotice}</span>
          <button
            type="button"
            onClick={() => setGeoNotice(null)}
            className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Map Viewport */}
      <div className={`relative w-full ${compact ? 'h-[270px]' : 'flex-1 min-h-[380px]'}`}>
        <RouteLeafletMap forceSingleQuantum />
      </div>

      {/* Live Telemetry Strip */}
      <div className="px-3.5 py-3 border-t border-[var(--border-hairline)] bg-[#04081A]/85 grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3 items-center">
        {/* Truck ID & Status */}
        <div className="col-span-2 sm:col-span-2 flex items-center gap-2.5 min-w-0">
          <div className="h-10 w-12 shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[#0B1434] flex items-center justify-center p-1">
            <Truck3DVisual status={liveTelemetry.status} className="w-10 h-7" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-[13px] font-bold text-[var(--ink-primary)]">
                {activeKey}
              </span>
              <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                {activeVeh?.id ?? 'VEH-01'}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold border ${palette.pillClass}`}
              >
                {liveTelemetry.status}
              </span>
            </div>
            <div className="font-mono text-[10px] text-[var(--ink-secondary)] truncate">
              {liveTelemetry.locationLabel}
            </div>
          </div>
        </div>

        {/* Live GPS Coordinates */}
        <div>
          <div className="font-mono text-[9px] uppercase text-[var(--ink-muted)]">
            Live GPS
          </div>
          <div className="font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-primary)]">
            {liveTelemetry.lat.toFixed(4)}, {liveTelemetry.lng.toFixed(4)}
          </div>
        </div>

        {/* Speed & Heading */}
        <div>
          <div className="font-mono text-[9px] uppercase text-[var(--ink-muted)]">
            Speed / Heading
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-primary)]">
            <span>{liveTelemetry.speedKmh} km/h</span>
            <span className="inline-flex items-center gap-0.5 text-[#00D8FF]">
              <Navigation
                className="h-3 w-3"
                style={{ transform: `rotate(${liveTelemetry.headingDeg}deg)` }}
              />
              {liveTelemetry.cardinal}
            </span>
          </div>
        </div>

        {/* Current Stop */}
        <div>
          <div className="font-mono text-[9px] uppercase text-[var(--ink-muted)]">
            Current Stop
          </div>
          <div className="font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-primary)]">
            #{liveTelemetry.currentStopIndex + 1} of {liveTelemetry.totalStops}
          </div>
        </div>

        {/* Remaining Distance & ETA */}
        <div>
          <div className="font-mono text-[9px] uppercase text-[var(--ink-muted)]">
            Rem. Dist / ETA
          </div>
          <div className="font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-primary)]">
            {liveTelemetry.remainingKm.toFixed(1)} km · {liveTelemetry.etaMins}m
          </div>
        </div>

        {/* Route Progress */}
        <div>
          <div className="flex items-center justify-between font-mono text-[9px] uppercase text-[var(--ink-muted)] mb-1">
            <span>Progress</span>
            <span className="tabular-nums text-[#00D8FF]">
              {liveTelemetry.progressPct}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#191E29] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#1E6BFF] to-[#00E58F] transition-all duration-200"
              style={{ width: `${liveTelemetry.progressPct}%` }}
            />
          </div>
        </div>

        {/* Capacity Ring + Drawer Action */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <svg width="36" height="36" viewBox="0 0 36 36" className="shrink-0">
              <circle
                cx="18"
                cy="18"
                r={ringRadius}
                fill="none"
                stroke="rgba(148,163,184,0.2)"
                strokeWidth="3.5"
              />
              <circle
                cx="18"
                cy="18"
                r={ringRadius}
                fill="none"
                stroke={
                  liveTelemetry.usedPct > 85
                    ? '#FF8C1A'
                    : '#00E58F'
                }
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                transform="rotate(-90 18 18)"
              />
              <text
                x="18"
                y="21"
                textAnchor="middle"
                className="fill-[var(--ink-primary)] font-mono text-[8.5px] font-bold"
              >
                {liveTelemetry.usedPct}%
              </text>
            </svg>
            <div className="font-mono text-[9.5px] leading-tight text-[var(--ink-secondary)]">
              <div className="font-semibold text-[var(--ink-primary)] tabular-nums">
                {liveTelemetry.unitsLeft}u
              </div>
              <div>left</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openTruckDrawer(activeKey)}
            className="inline-flex items-center gap-1 h-7 rounded-lg border border-[#00D8FF]/45 bg-[#0B1434] px-2 font-mono text-[10px] font-semibold text-[#00D8FF] hover:bg-[#1E6BFF]/20 cursor-pointer shrink-0"
          >
            <Truck className="h-3 w-3" />
            <span>Details</span>
          </button>
        </div>
      </div>
    </div>
  );
}
