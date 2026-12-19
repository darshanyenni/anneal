import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  LocateFixed,
  Navigation,
  Play,
  Radio,
  StepForward,
} from 'lucide-react';
import {
  Truck3DVisual,
  getTruckStatusPalette,
} from '@/components/icons/Truck3DVisual';
import { headingToCardinal } from '@/components/sections/EmployeeTruckCard';
import { Button } from '@/components/ui/button';
import { getCorridorLandmarks } from '@/data/defaultVizagShipments';
import { worldToLatLng } from '@/engine/geoProjection';
import { annealWorkerClient } from '@/engine/workerClient';
import {
  computeBearingDeg,
  useSimulationStore,
} from '@/store/useSimulationStore';
import type {
  IncidentCategory,
  TruckLiveStatus,
  WorkerSnapshot,
} from '@/types/simulation';
import { cn } from '@/lib/utils';

function distKm(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by) * 140;
}

export function DriverPortalView() {
  const {
    scenario,
    fleet,
    truckLocations,
    selectedDriverTruckId,
    setSelectedDriverTruckId,
    updateTruckLocation,
    igniteAnneal,
    addIncident,
    openTruckDrawer,
    returnToDashboardHub,
    avgSpeedKmh,
    stopDwellMin,
    setActiveSection,
    setSelectedTruckId,
    setRouteViewMode,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );
  const [deliveredIds, setDeliveredIds] = useState<number[]>([]);
  const [gpsNotice, setGpsNotice] = useState<string>('Simulated GPS');
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueCat, setIssueCat] = useState<IncidentCategory>('Traffic Delay');
  const [issueNote, setIssueNote] = useState('');
  const [issueSent, setIssueSent] = useState(false);

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const truckIndex = Math.max(0, Number(selectedDriverTruckId.replace('T', '')) - 1);
  const landmarks = getCorridorLandmarks(scenario.id);
  const currentLoc = truckLocations[selectedDriverTruckId] ?? {
    truckId: selectedDriverTruckId,
    lat: landmarks[0]?.lat ?? 17.7041,
    lng: landmarks[0]?.lng ?? 83.2976,
    locationLabel: landmarks[0]?.label ?? 'VIZAG-AP CORE',
    status: 'At Depot' as TruckLiveStatus,
    headingDeg: 0,
    speedKmh: 0,
    currentStopIndex: 0,
    progress: 0,
    updatedAt: new Date().toISOString(),
  };

  const graph = snapshot?.graph;
  const nodes = graph?.nodes ?? [];
  const depot = nodes[0];
  const qSol =
    snapshot?.quantumSolution.kind === 'routing' ? snapshot.quantumSolution : null;
  const route = qSol?.routes[truckIndex] ?? [];
  const vehicleInfo = fleet[truckIndex];
  const cap = vehicleInfo?.maxCapacity ?? qSol?.vehicleCapacity ?? 158;
  const routeLoad = route.reduce((sum, nid) => sum + (nodes[nid]?.demand ?? 0), 0);
  const usedPct = Math.min(100, Math.round((routeLoad / Math.max(1, cap)) * 100));
  const unitsLeft = cap - routeLoad;

  let totalDistKm = 0;
  if (depot && route.length > 0) {
    let prev = depot;
    for (const nid of route) {
      const nd = nodes[nid];
      if (!nd) continue;
      totalDistKm += distKm(prev.x, prev.y, nd.x, nd.y);
      prev = nd;
    }
    totalDistKm += distKm(prev.x, prev.y, depot.x, depot.y);
  }
  const remainingKm = Math.max(0, totalDistKm * (1 - (currentLoc.progress ?? 0)));
  const etaHours =
    remainingKm / Math.max(1, avgSpeedKmh) +
    (Math.max(0, route.length - (currentLoc.currentStopIndex ?? 0)) * stopDwellMin) /
      60;
  const etaLabel =
    route.length === 0
      ? 'At Depot'
      : etaHours < 1
        ? `~${Math.max(3, Math.round(etaHours * 60))} min`
        : `${etaHours.toFixed(1)} hrs`;

  const nextStopIdx = Math.min(
    Math.max(0, route.length - 1),
    currentLoc.currentStopIndex ?? 0
  );
  const nextStopNode = route[nextStopIdx] !== undefined ? nodes[route[nextStopIdx]] : undefined;

  const palette = getTruckStatusPalette(currentLoc.status);
  const cardinal = headingToCardinal(currentLoc.headingDeg ?? 0);
  const ringR = 17;
  const ringCirc = 2 * Math.PI * ringR;
  const ringDash = Math.round((usedPct / 100) * ringCirc);

  const handleStartTrip = () => {
    igniteAnneal();
    if (nextStopNode && depot) {
      const [sLat, sLng] = worldToLatLng(
        nextStopNode.x,
        nextStopNode.y,
        scenario.id,
        graph?.geoBounds
      );
      const heading = computeBearingDeg(currentLoc.lat, currentLoc.lng, sLat, sLng);
      updateTruckLocation(selectedDriverTruckId, {
        status: 'En Route',
        locationLabel: `En route → ${nextStopNode.label}`,
        headingDeg: heading,
        speedKmh: avgSpeedKmh,
        currentStopIndex: 0,
        progress: 0.08,
      });
    } else {
      updateTruckLocation(selectedDriverTruckId, { status: 'En Route' });
    }
  };

  const handleSimulateNextMove = () => {
    if (route.length === 0) return;
    const targetIdx = Math.min(route.length - 1, (currentLoc.currentStopIndex ?? 0) + 1);
    const targetNode = nodes[route[targetIdx]];
    if (!targetNode) return;
    const [tLat, tLng] = worldToLatLng(
      targetNode.x,
      targetNode.y,
      scenario.id,
      graph?.geoBounds
    );
    const nextLat = currentLoc.lat + (tLat - currentLoc.lat) * 0.55;
    const nextLng = currentLoc.lng + (tLng - currentLoc.lng) * 0.55;
    const heading = computeBearingDeg(currentLoc.lat, currentLoc.lng, tLat, tLng);
    updateTruckLocation(selectedDriverTruckId, {
      lat: nextLat,
      lng: nextLng,
      locationLabel: `Approaching Stop #${targetIdx + 1}: ${targetNode.label}`,
      status: 'En Route',
      headingDeg: heading,
      speedKmh: avgSpeedKmh,
      currentStopIndex: targetIdx,
      progress: Math.min(0.95, (targetIdx + 0.5) / Math.max(1, route.length)),
    });
    setGpsNotice('Simulated GPS');
  };

  const handleUseDeviceGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsNotice('Simulated GPS (Device GPS unavailable)');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const heading = computeBearingDeg(
          currentLoc.lat,
          currentLoc.lng,
          pos.coords.latitude,
          pos.coords.longitude
        );
        updateTruckLocation(selectedDriverTruckId, {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          locationLabel: 'Device GPS Fix',
          status: 'En Route',
          headingDeg: pos.coords.heading ?? heading,
        });
        setGpsNotice('Device GPS Active');
      },
      () => {
        setGpsNotice('Simulated GPS (Permission denied — safe fallback)');
      },
      { timeout: 4500 }
    );
  };

  const toggleDelivered = (nodeId: number, stopIdx: number, stopLabel: string) => {
    const already = deliveredIds.includes(nodeId);
    setDeliveredIds((prev) =>
      already ? prev.filter((id) => id !== nodeId) : [...prev, nodeId]
    );
    if (!already) {
      const nextIdx = Math.min(route.length - 1, stopIdx + 1);
      updateTruckLocation(selectedDriverTruckId, {
        locationLabel: `Delivered #${stopIdx + 1} ${stopLabel}`,
        status: 'En Route',
        currentStopIndex: nextIdx,
        progress: Math.min(1, (stopIdx + 1) / Math.max(1, route.length)),
      });
    }
  };

  const handleReportIssue = (e: React.FormEvent) => {
    e.preventDefault();
    const desc =
      issueNote.trim() ||
      `Driver ${selectedDriverTruckId} reported ${issueCat} near ${currentLoc.locationLabel}`;
    addIncident({
      truckId: selectedDriverTruckId,
      category: issueCat,
      severity: 'High',
      description: desc,
      reportedBy: `Driver (${selectedDriverTruckId})`,
    });
    updateTruckLocation(selectedDriverTruckId, { status: 'Delayed' });
    setIssueNote('');
    setIssueSent(true);
    setIssueOpen(false);
    setTimeout(() => setIssueSent(false), 2600);
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-4">
      {/* 1. Driver Header: Back to Hub, Driver Selector, Big Status Pill, Compact Capacity Ring & Direction Arrow */}
      <div className="nexus-glass-panel rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={returnToDashboardHub}
            className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-[#00D8FF]/45 bg-[#1E6BFF]/15 px-3 font-mono text-[11px] font-semibold text-[#00D8FF] hover:bg-[#1E6BFF]/25 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Hub</span>
          </button>

          <select
            aria-label="Select Assigned Driver Truck"
            value={selectedDriverTruckId}
            onChange={(e) => {
              setSelectedDriverTruckId(e.target.value);
              setDeliveredIds([]);
            }}
            className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 font-mono text-[11.5px] font-semibold text-[var(--ink-primary)] cursor-pointer"
          >
            {Array.from({ length: Math.min(14, Math.max(4, fleet.length)) }, (_, idx) => {
              const id = `T${idx + 1}`;
              return (
                <option key={id} value={id}>
                  Driver #{String(idx + 1).padStart(2, '0')} · {id}
                </option>
              );
            })}
          </select>

          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-bold',
              palette.pillClass
            )}
          >
            <Radio className="h-3 w-3" />
            {palette.badgeText}
          </span>
        </div>

        {/* Compact Capacity Ring + Direction Arrow Circle */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="relative h-11 w-11 flex items-center justify-center shrink-0">
              <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r={ringR} fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="4" />
                <circle
                  cx="22"
                  cy="22"
                  r={ringR}
                  fill="none"
                  stroke={unitsLeft < 0 ? '#EF4444' : '#00E58F'}
                  strokeWidth="4"
                  strokeDasharray={`${ringDash} ${ringCirc}`}
                  strokeLinecap="round"
                  transform="rotate(-90 22 22)"
                />
              </svg>
              <span className="absolute font-tabular text-[9.5px] font-bold text-[var(--ink-primary)]">
                {usedPct}%
              </span>
            </div>
            <div className="font-mono text-[10.5px]">
              <div className="text-[var(--ink-muted)]">Capacity</div>
              <div className="font-tabular font-semibold text-[#00E58F]">
                {unitsLeft}u left
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="h-10 w-10 rounded-full border border-[#00D8FF]/45 bg-[#04081A]/80 flex items-center justify-center shrink-0">
              <Navigation
                className="h-4 w-4 text-[#00D8FF]"
                style={{ transform: `rotate(${Math.round((currentLoc.headingDeg ?? 0) - 45)}deg)` }}
              />
            </div>
            <div className="font-mono text-[10.5px]">
              <div className="text-[#00D8FF] font-semibold">Heading {cardinal}</div>
              <div className="text-[var(--ink-muted)]">{gpsNotice}</div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Highlighted Assigned Truck Card */}
      <div className="nexus-glass-card-3d rounded-2xl border border-[#1E6BFF]/45 p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[#04081A]/80 px-3 py-2 shrink-0">
            <Truck3DVisual status={currentLoc.status} className="w-24 h-14" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="font-display text-lg sm:text-xl font-bold text-[var(--ink-primary)]">
              {selectedDriverTruckId} · {vehicleInfo?.type ?? 'Heavy Freight 18T'}
            </div>
            <div className="font-mono text-[11.5px] text-[#00D8FF] truncate">
              Next Stop: {nextStopNode ? `#${nextStopIdx + 1} ${nextStopNode.label}` : 'VIZAG-AP CORE'}
            </div>
            <div className="flex flex-wrap items-center gap-3 font-tabular text-[11px] text-[var(--ink-secondary)]">
              <span>Remaining: <b className="text-[var(--ink-primary)]">{remainingKm.toFixed(1)} km</b></span>
              <span>ETA: <b className="text-[#00E58F]">{etaLabel}</b></span>
              <span>Coords: <b className="text-[#00D8FF]">{currentLoc.lat.toFixed(4)}, {currentLoc.lng.toFixed(4)}</b></span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            onClick={() => openTruckDrawer(selectedDriverTruckId)}
            className="h-10 rounded-xl border border-[#00D8FF]/45 bg-[#1E6BFF]/20 hover:bg-[#1E6BFF]/35 text-[#00D8FF] font-mono text-[11px] font-semibold px-3.5 cursor-pointer"
          >
            3D Truck Details
          </Button>
          <Button
            type="button"
            onClick={() => {
              setSelectedTruckId(truckIndex);
              setRouteViewMode('map');
              setActiveSection('routing');
            }}
            className="h-10 rounded-xl bg-[#1E6BFF] hover:bg-[#1557D6] text-white font-mono text-[11px] font-semibold px-3.5 cursor-pointer"
          >
            Open Live Map
          </Button>
        </div>
      </div>

      {/* 3. Large Mobile-Friendly Trip Controls + Report Issue Button */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Button
          type="button"
          onClick={handleStartTrip}
          className="h-12 gap-2 rounded-xl bg-gradient-to-r from-[#00C878] to-[#0284C7] hover:opacity-95 text-white font-mono text-[12px] font-bold cursor-pointer shadow-lg"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>Start Trip</span>
        </Button>

        <Button
          type="button"
          onClick={handleSimulateNextMove}
          className="h-12 gap-2 rounded-xl bg-[#1E6BFF] hover:bg-[#1557D6] text-white font-mono text-[12px] font-bold cursor-pointer"
        >
          <StepForward className="h-4 w-4" />
          <span>Simulate Next Move</span>
        </Button>

        <Button
          type="button"
          onClick={handleUseDeviceGps}
          className="h-12 gap-2 rounded-xl border border-[#00D8FF]/45 bg-[var(--bg-recessed)] hover:bg-[#1E6BFF]/20 text-[#00D8FF] font-mono text-[11.5px] font-semibold cursor-pointer"
        >
          <LocateFixed className="h-4 w-4" />
          <span>Use Device GPS</span>
        </Button>

        <Button
          type="button"
          onClick={() => setIssueOpen((v) => !v)}
          className="h-12 gap-2 rounded-xl border border-[#FF8C1A]/55 bg-[#FF8C1A]/18 hover:bg-[#FF8C1A]/30 text-[#FF8C1A] font-mono text-[11.5px] font-bold cursor-pointer"
        >
          <AlertTriangle className="h-4 w-4" />
          <span>Report Issue / Delay</span>
        </Button>
      </div>

      {issueSent && (
        <div className="rounded-xl border border-[#00E58F]/45 bg-[#00E58F]/15 px-4 py-2.5 font-mono text-[11.5px] font-semibold text-[#00E58F]">
          Alert sent to Admin &amp; Employee Incidents &amp; Alerts feed!
        </div>
      )}

      {issueOpen && (
        <form
          onSubmit={handleReportIssue}
          className="nexus-glass-panel rounded-xl border border-[#FF8C1A]/45 p-4 space-y-3"
        >
          <div className="font-mono text-[11px] font-semibold text-[#FF8C1A]">
            QUICK DRIVER INCIDENT / DELAY REPORT ({selectedDriverTruckId})
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={issueCat}
              onChange={(e) => setIssueCat(e.target.value as IncidentCategory)}
              className="h-10 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 font-mono text-[11px] text-[var(--ink-primary)]"
            >
              <option value="Traffic Delay">Traffic Delay</option>
              <option value="Breakdown">Breakdown</option>
              <option value="Road Closure">Road Closure</option>
              <option value="Shipment Issue">Shipment Issue</option>
            </select>
            <input
              type="text"
              value={issueNote}
              onChange={(e) => setIssueNote(e.target.value)}
              placeholder="Optional delay/issue note..."
              className="flex-1 h-10 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 font-mono text-[11px] text-[var(--ink-primary)]"
            />
            <Button
              type="submit"
              className="h-10 bg-[#FF8C1A] hover:bg-[#EA580C] text-[#04081A] font-mono text-[11.5px] font-bold px-4 cursor-pointer"
            >
              Send Alert
            </Button>
          </div>
        </form>
      )}

      {/* 4. Numbered Stop Checklist (1 -> 2 -> 3 ...) */}
      <div className="nexus-glass-panel rounded-2xl border p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[11.5px] font-semibold uppercase text-[var(--ink-primary)]">
            Numbered Stop Checklist ({route.length} Stops)
          </span>
          <span className="font-tabular text-[11.5px] font-semibold text-[#00E58F]">
            {deliveredIds.length}/{route.length} Delivered
          </span>
        </div>

        {route.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/60 p-6 text-center font-mono text-[12px] text-[var(--ink-muted)]">
            No stops assigned to {selectedDriverTruckId}. Select another truck or run optimization.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {route.map((nid, idx) => {
              const nd = nodes[nid];
              if (!nd) return null;
              const done = deliveredIds.includes(nid);
              return (
                <div
                  key={nid}
                  className={cn(
                    'rounded-xl border p-3 flex items-center justify-between gap-3 transition-colors',
                    done
                      ? 'border-[#00E58F]/45 bg-[#00E58F]/12'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)]/75'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-tabular text-[12px] font-bold',
                        done
                          ? 'bg-[#00E58F] text-[#04081A]'
                          : 'bg-[#1E6BFF] text-white'
                      )}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-mono text-[12px] font-semibold text-[var(--ink-primary)] truncate">
                        {nd.label}
                      </div>
                      <div className="font-tabular text-[10.5px] text-[var(--ink-muted)]">
                        {nd.demand}u cargo · {nd.windowStart}h–{nd.windowEnd}h
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleDelivered(nid, idx, nd.label)}
                    className={cn(
                      'inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 font-mono text-[11px] font-semibold shrink-0 cursor-pointer transition-colors',
                      done
                        ? 'border-[#00E58F]/50 bg-[#00E58F]/20 text-[#00E58F]'
                        : 'border-[#1E6BFF]/50 bg-[#1E6BFF] text-white hover:bg-[#1557D6]'
                    )}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{done ? 'Delivered' : 'Mark Delivered'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
