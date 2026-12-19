import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Compass,
  Gauge,
  MapPin,
  Navigation,
  Radio,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Truck3DVisual,
  getTruckStatusPalette,
} from '@/components/icons/Truck3DVisual';
import { Button } from '@/components/ui/button';
import { worldToLatLng } from '@/engine/geoProjection';
import { annealWorkerClient } from '@/engine/workerClient';
import {
  computeBearingDeg,
  peekSharedFleetProgress,
  useSimulationStore,
} from '@/store/useSimulationStore';
import type { TruckLiveStatus, WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

type DrawerTab = 'details' | 'route' | 'history';

function distKm(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by) * 140;
}

export function TruckDetailsDrawer() {
  const {
    detailTruckId,
    closeTruckDrawer,
    trackTruckLive,
    optimizeTruckRoute,
    truckLocations,
    truckHistory,
    fleet,
    scenario,
    status,
    fleetPlaying,
    simulateLiveMovement,
    avgSpeedKmh,
    stopDwellMin,
    comparisonMode,
  } = useSimulationStore();

  const [tab, setTab] = useState<DrawerTab>('details');
  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );
  const [, setTick] = useState(0);

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  useEffect(() => {
    if (!detailTruckId) return;
    setTab('details');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTruckDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailTruckId, closeTruckDrawer]);

  // Smoothly refresh live drawer telemetry while drawer is open and fleet is moving
  useEffect(() => {
    if (!detailTruckId || (!fleetPlaying && !simulateLiveMovement && status !== 'annealing')) {
      return;
    }
    const id = setInterval(() => setTick((t) => t + 1), 350);
    return () => clearInterval(id);
  }, [detailTruckId, fleetPlaying, simulateLiveMovement, status]);

  if (!detailTruckId) return null;

  const truckIdx = Math.max(0, Number(detailTruckId.replace('T', '')) - 1);
  const truckNum = truckIdx + 1;
  const veh = fleet[truckIdx];
  const graph = snapshot?.graph;
  const nodes = graph?.nodes ?? [];
  const depot = nodes[0];
  const sol =
    comparisonMode === 'classical' && snapshot?.classicalSolution.kind === 'routing'
      ? snapshot.classicalSolution
      : snapshot?.quantumSolution.kind === 'routing'
        ? snapshot.quantumSolution
        : snapshot?.classicalSolution.kind === 'routing'
          ? snapshot.classicalSolution
          : null;

  const route = sol?.routes[truckIdx] ?? [];
  const cap = veh?.maxCapacity ?? sol?.vehicleCapacity ?? 158;
  const routeLoad = route.reduce((s, nid) => s + (nodes[nid]?.demand ?? 0), 0);
  const usedPct = Math.min(100, Math.round((routeLoad / Math.max(1, cap)) * 100));
  const unitsLeft = cap - routeLoad;

  // Build route leg distances & total trip geometry
  let totalDistKm = 0;
  const stopLegs: Array<{
    seq: number;
    nodeId: number;
    label: string;
    demand: number;
    windowStart: number;
    windowEnd: number;
    legKm: number;
    cumKm: number;
  }> = [];

  if (depot) {
    let prevX = depot.x;
    let prevY = depot.y;
    route.forEach((nid, sIdx) => {
      const nd = nodes[nid];
      if (!nd) return;
      const legKm = distKm(prevX, prevY, nd.x, nd.y);
      totalDistKm += legKm;
      stopLegs.push({
        seq: sIdx + 1,
        nodeId: nid,
        label: nd.label,
        demand: nd.demand,
        windowStart: nd.windowStart,
        windowEnd: nd.windowEnd,
        legKm,
        cumKm: totalDistKm,
      });
      prevX = nd.x;
      prevY = nd.y;
    });
    if (route.length > 0) {
      totalDistKm += distKm(prevX, prevY, depot.x, depot.y);
    }
  }

  const depotLatLng = depot
    ? worldToLatLng(depot.x, depot.y, scenario.id, graph?.geoBounds)
    : ([17.7041, 83.2976] as [number, number]);
  const storedLoc = truckLocations[detailTruckId];
  const hasCustomOverride = Boolean(
    storedLoc &&
      (simulateLiveMovement ||
        storedLoc.status !== 'At Depot' ||
        Math.abs(storedLoc.lat - depotLatLng[0]) > 0.006 ||
        Math.abs(storedLoc.lng - depotLatLng[1]) > 0.006)
  );

  const sharedProgress = peekSharedFleetProgress();
  const isPlayingPlayback = fleetPlaying || status === 'annealing';
  const playbackProgress =
    route.length > 0 && (isPlayingPlayback || sharedProgress > 0)
      ? ((sharedProgress + truckIdx * 0.13) % 1 + 1) % 1
      : 0;

  let liveLat = storedLoc?.lat ?? depotLatLng[0];
  let liveLng = storedLoc?.lng ?? depotLatLng[1];
  let headingDeg = storedLoc?.headingDeg ?? 0;
  let progressFrac = storedLoc?.progress ?? playbackProgress;
  let currentStopIndex = storedLoc?.currentStopIndex ?? 0;
  let liveLabel = storedLoc?.locationLabel ?? depot?.label ?? 'VIZAG-AP CORE';
  let liveStatus: TruckLiveStatus = storedLoc?.status ?? 'At Depot';
  let speedKmh = storedLoc?.speedKmh ?? 0;

  if (!hasCustomOverride && depot && route.length > 0 && (isPlayingPlayback || sharedProgress > 0)) {
    const pts = [
      { x: depot.x, y: depot.y, label: depot.label || 'VIZAG-AP CORE' },
      ...route.map((nid) => nodes[nid]).filter(Boolean),
      { x: depot.x, y: depot.y, label: depot.label || 'VIZAG-AP CORE' },
    ];
    const scaled = playbackProgress * (pts.length - 1);
    const segIdx = Math.min(pts.length - 2, Math.floor(scaled));
    const frac = scaled - segIdx;
    const p0 = pts[segIdx];
    const p1 = pts[segIdx + 1];
    const wx = p0.x + (p1.x - p0.x) * frac;
    const wy = p0.y + (p1.y - p0.y) * frac;
    [liveLat, liveLng] = worldToLatLng(wx, wy, scenario.id, graph?.geoBounds);
    const [nLat, nLng] = worldToLatLng(p1.x, p1.y, scenario.id, graph?.geoBounds);
    headingDeg = computeBearingDeg(liveLat, liveLng, nLat, nLng);
    progressFrac = playbackProgress;
    currentStopIndex = Math.min(route.length, segIdx);
    liveLabel = `En route → ${p1.label}`;
    liveStatus = isPlayingPlayback ? 'En Route' : 'At Depot';
    speedKmh = isPlayingPlayback ? avgSpeedKmh : 0;
  }

  const remainingKm = Math.max(0, totalDistKm * (1 - progressFrac));
  const etaHours =
    remainingKm / Math.max(1, avgSpeedKmh) +
    (Math.max(0, route.length - currentStopIndex) * stopDwellMin) / 60;
  const etaText =
    route.length === 0
      ? 'At Depot'
      : etaHours < 1
        ? `~${Math.max(2, Math.round(etaHours * 60))} min`
        : `${etaHours.toFixed(1)} hrs`;

  const destinationLabel =
    stopLegs[currentStopIndex]?.label ?? stopLegs[stopLegs.length - 1]?.label ?? 'VIZAG-AP CORE';

  const palette = getTruckStatusPalette(liveStatus);
  const events = truckHistory[detailTruckId] ?? [];

  const ringCircumference = 2 * Math.PI * 26;
  const ringDash = Math.round((usedPct / 100) * ringCircumference);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[1400] pointer-events-none flex justify-end">
        {/* Click-outside backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeTruckDrawer}
          className="pointer-events-auto flex-1 bg-black/40 backdrop-blur-[2px]"
          aria-hidden="true"
        />

        {/* Right Slide-Over Panel */}
        <motion.aside
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          aria-label="Truck Telemetry Details Drawer"
          className="pointer-events-auto w-full max-w-[430px] h-full nexus-glass-panel border-l flex flex-col overflow-hidden shadow-2xl"
        >
          {/* Drawer Header */}
          <div className="shrink-0 border-b border-[var(--border-hairline)] p-4 space-y-3 bg-[var(--bg-recessed)]/50">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeTruckDrawer}
                  className="inline-flex items-center gap-1 h-7 rounded-lg border border-[#00D8FF]/45 bg-[#1E6BFF]/15 px-2 font-mono text-[10.5px] font-semibold text-[#00D8FF] hover:bg-[#1E6BFF]/25 cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                  <span>Back</span>
                </button>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#00D8FF]/40 bg-[#00D8FF]/10 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#00D8FF]">
                  <Radio className="h-2.5 w-2.5" />
                  Simulated GPS
                </span>
              </div>
              <button
                type="button"
                onClick={closeTruckDrawer}
                aria-label="Close Truck Details Drawer"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[#00D8FF] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[#04081A]/75 px-2 py-1 shrink-0">
                  <Truck3DVisual status={liveStatus} className="w-16 h-10" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-[var(--ink-primary)]">
                      {detailTruckId} · TRK-{String(truckNum).padStart(2, '0')}
                    </h3>
                  </div>
                  <div className="font-mono text-[11px] text-[var(--ink-secondary)] truncate">
                    {veh?.type ?? 'Heavy Freight 18T'} · Max {cap}u ({(cap * 0.08).toFixed(1)}t)
                  </div>
                  <span
                    className={cn(
                      'mt-1 inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold',
                      palette.pillClass
                    )}
                  >
                    {palette.badgeText}
                  </span>
                </div>
              </div>
            </div>

            {/* 3 Tabs: Details | Route | History */}
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/65 p-1 font-mono text-[11px]">
              {(['details', 'route', 'history'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={cn(
                    'rounded-md py-1.5 font-semibold capitalize transition-all cursor-pointer',
                    tab === t
                      ? 'bg-[#1E6BFF] text-white shadow-sm'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  )}
                >
                  {t}
                  {t === 'route' ? ` (${stopLegs.length})` : ''}
                </button>
              ))}
            </div>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {tab === 'details' && (
              <>
                {/* Live GPS Location + Heading Card */}
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/75 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-[#00D8FF]">
                      <MapPin className="h-3.5 w-3.5" />
                      LIVE TELEMETRY BEACON
                    </span>
                    <span className="inline-flex items-center gap-1 font-tabular text-[10.5px] text-[var(--ink-secondary)]">
                      <Compass
                        className="h-3.5 w-3.5 text-[#00E58F]"
                        style={{ transform: `rotate(${Math.round(headingDeg)}deg)` }}
                      />
                      {Math.round(headingDeg)}°
                    </span>
                  </div>
                  <div className="font-display text-[15px] font-semibold text-[var(--ink-primary)]">
                    {liveLabel}
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-tabular text-[11px]">
                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/60 px-2.5 py-1.5">
                      <div className="text-[9.5px] text-[var(--ink-muted)]">Coordinates</div>
                      <div className="font-semibold text-[#00D8FF]">
                        {liveLat.toFixed(4)}, {liveLng.toFixed(4)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/60 px-2.5 py-1.5">
                      <div className="text-[9.5px] text-[var(--ink-muted)]">Destination / Speed</div>
                      <div className="font-semibold text-[var(--ink-primary)] truncate">
                        {destinationLabel} · {speedKmh} km/h
                      </div>
                    </div>
                  </div>
                </div>

                {/* Distance, ETA & Route Progress Bar */}
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/75 p-3.5 space-y-3">
                  <div className="grid grid-cols-3 gap-2 font-tabular">
                    <div>
                      <div className="font-mono text-[9.5px] text-[var(--ink-muted)]">Total Dist</div>
                      <div className="text-sm font-bold text-[var(--ink-primary)]">
                        {totalDistKm.toFixed(1)} km
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-[9.5px] text-[var(--ink-muted)]">Remaining</div>
                      <div className="text-sm font-bold text-[#00D8FF]">
                        {remainingKm.toFixed(1)} km
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-[9.5px] text-[var(--ink-muted)]">Est. ETA</div>
                      <div className="text-sm font-bold text-[#00E58F]">{etaText}</div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-[var(--ink-secondary)]">Route Progress</span>
                      <span className="font-tabular font-semibold text-[#00D8FF]">
                        {Math.round(progressFrac * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#04081A] overflow-hidden border border-[var(--border-hairline)]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#1E6BFF] via-[#00D8FF] to-[#00E58F] transition-all duration-300"
                        style={{ width: `${Math.round(progressFrac * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Circular Capacity Ring */}
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/75 p-3.5 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-[var(--ink-primary)]">
                      <Gauge className="h-3.5 w-3.5 text-[#00E58F]" />
                      <span>CARGO CAPACITY RING</span>
                    </div>
                    <div className="font-tabular text-lg font-bold text-[var(--ink-primary)]">
                      {routeLoad} / {cap}u
                    </div>
                    <div
                      className={cn(
                        'font-mono text-[11px] font-medium',
                        unitsLeft < 0 ? 'text-[#EF4444]' : 'text-[#00E58F]'
                      )}
                    >
                      {unitsLeft < 0
                        ? `${Math.abs(unitsLeft)} units overloaded`
                        : `${unitsLeft} units left`}
                    </div>
                  </div>

                  <div className="relative h-16 w-16 shrink-0 flex items-center justify-center">
                    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
                      <circle
                        cx="32"
                        cy="32"
                        r="26"
                        fill="none"
                        stroke="rgba(148,163,184,0.2)"
                        strokeWidth="6"
                      />
                      <circle
                        cx="32"
                        cy="32"
                        r="26"
                        fill="none"
                        stroke={unitsLeft < 0 ? '#EF4444' : '#00E58F'}
                        strokeWidth="6"
                        strokeDasharray={`${ringDash} ${ringCircumference}`}
                        strokeLinecap="round"
                        transform="rotate(-90 32 32)"
                      />
                    </svg>
                    <span className="absolute font-tabular text-[12px] font-bold text-[var(--ink-primary)]">
                      {usedPct}%
                    </span>
                  </div>
                </div>
              </>
            )}

            {tab === 'route' && (
              <div className="space-y-2">
                {stopLegs.length === 0 ? (
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/60 p-6 text-center font-mono text-[11.5px] text-[var(--ink-muted)]">
                    No active stops assigned to {detailTruckId}. Run optimization to generate stop sequence.
                  </div>
                ) : (
                  stopLegs.map((stop, sIdx) => {
                    const stLabel =
                      sIdx < currentStopIndex
                        ? 'Done'
                        : sIdx === currentStopIndex
                          ? 'Next'
                          : 'Pending';
                    return (
                      <div
                        key={stop.nodeId}
                        className={cn(
                          'rounded-xl border p-3 flex items-center justify-between gap-2',
                          stLabel === 'Next'
                            ? 'border-[#00D8FF]/55 bg-[#1E6BFF]/15'
                            : stLabel === 'Done'
                              ? 'border-[#00E58F]/35 bg-[#00E58F]/10'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)]/70'
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={cn(
                              'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-tabular text-[11px] font-bold',
                              stLabel === 'Done'
                                ? 'bg-[#00E58F] text-[#04081A]'
                                : stLabel === 'Next'
                                  ? 'bg-[#00D8FF] text-[#04081A]'
                                  : 'bg-[#1E293B] text-[var(--ink-secondary)]'
                            )}
                          >
                            {stop.seq}
                          </span>
                          <div className="min-w-0">
                            <div className="font-mono text-[11.5px] font-semibold text-[var(--ink-primary)] truncate">
                              {stop.label}
                            </div>
                            <div className="font-tabular text-[10px] text-[var(--ink-muted)]">
                              {stop.demand}u · {stop.windowStart}h–{stop.windowEnd}h · +{stop.legKm.toFixed(1)} km leg
                            </div>
                          </div>
                        </div>

                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold shrink-0',
                            stLabel === 'Done'
                              ? 'border-[#00E58F]/45 text-[#00E58F]'
                              : stLabel === 'Next'
                                ? 'border-[#00D8FF]/45 text-[#00D8FF]'
                                : 'border-[var(--border-hairline)] text-[var(--ink-muted)]'
                          )}
                        >
                          {stLabel}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'history' && (
              <div className="space-y-2.5">
                {currentStopIndex > 0 && (
                  <div className="rounded-xl border border-[#00E58F]/35 bg-[#00E58F]/10 p-3 space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold text-[#00E58F]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>COMPLETED STOPS ({currentStopIndex})</span>
                    </div>
                    <div className="font-mono text-[11px] text-[var(--ink-primary)]">
                      {stopLegs
                        .slice(0, currentStopIndex)
                        .map((s) => `#${s.seq} ${s.label}`)
                        .join(' → ')}
                    </div>
                  </div>
                )}

                {events.map((evt) => {
                  const evtPal = getTruckStatusPalette(evt.status);
                  const ts = new Date(evt.timestamp).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: false,
                  });
                  return (
                    <div
                      key={evt.id}
                      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/75 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
                          {evt.label}
                        </span>
                        <span className="inline-flex items-center gap-1 font-tabular text-[10px] text-[var(--ink-muted)]">
                          <Clock className="h-3 w-3" />
                          {ts}
                        </span>
                      </div>
                      <div className="font-mono text-[10.5px] text-[var(--ink-secondary)]">
                        {evt.detail}
                      </div>
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-semibold',
                          evtPal.pillClass
                        )}
                      >
                        {evtPal.badgeText}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Drawer Bottom Action Bar */}
          <div className="shrink-0 border-t border-[var(--border-hairline)] bg-[var(--bg-recessed)]/60 p-3.5 grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              onClick={() => {
                trackTruckLive(detailTruckId);
                closeTruckDrawer();
              }}
              className="h-10 gap-2 rounded-xl bg-gradient-to-r from-[#1E6BFF] to-[#00D8FF]/90 hover:from-[#1557D6] hover:to-[#0284C7] text-white font-mono text-[11px] font-semibold cursor-pointer shadow-[0_6px_18px_-6px_rgba(0,216,255,0.6)]"
            >
              <Navigation className="h-3.5 w-3.5" />
              <span>Track Live</span>
            </Button>

            <Button
              type="button"
              onClick={() => {
                optimizeTruckRoute(detailTruckId);
                closeTruckDrawer();
              }}
              className="h-10 gap-2 rounded-xl border border-[#7C3AED]/55 bg-[#7C3AED]/20 hover:bg-[#7C3AED]/35 text-[#E9D5FF] font-mono text-[11px] font-semibold cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C4B5FD]" />
              <span>Optimize Route</span>
            </Button>
          </div>
        </motion.aside>
      </div>
    </AnimatePresence>
  );
}
