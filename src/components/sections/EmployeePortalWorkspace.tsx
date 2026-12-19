import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  MapPin,
  Navigation,
  Route,
  Settings,
  ShieldAlert,
  Sparkles,
  Truck,
  User,
  Wrench,
} from 'lucide-react';
import { RouteLeafletMap } from '@/components/map/RouteLeafletMap';
import { ActiveTrucksStrip } from '@/components/sections/ActiveTrucksStrip';
import { EmployeeTruckCard } from '@/components/sections/EmployeeTruckCard';
import { LiveTruckLocationCard } from '@/components/sections/LiveTruckLocationCard';
import { ShipmentsManagementView } from '@/components/sections/ShipmentsManagementView';
import { Button } from '@/components/ui/button';
import { annealWorkerClient } from '@/engine/workerClient';
import {
  peekSharedFleetProgress,
  useSimulationStore,
} from '@/store/useSimulationStore';
import type {
  IncidentCategory,
  TruckLiveStatus,
  WorkerSnapshot,
} from '@/types/simulation';
import { formatINR } from '@/utils/currency';
import { cn } from '@/lib/utils';

export function EmployeePortalWorkspace() {
  const {
    employeeTab,
    setEmployeeTab,
    fleet,
    truckLocations,
    fleetPlaying,
    simulateLiveMovement,
    status,
    scenario,
    params,
    fuelPricePerL,
    fuelEfficiencyKmPerL,
    setFuelPricePerL,
    setFuelEfficiencyKmPerL,
    lastSchedulingSummary,
    incidents,
    addIncident,
    resolveIncident,
    disruptions,
    openTruckDrawer,
    trackTruckLive,
    setActiveSection,
    setAiAssistantOpen,
    setComparisonMode,
    igniteAnneal,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  // Incident form state
  const [incTruckId, setIncTruckId] = useState('T1');
  const [incCategory, setIncCategory] = useState<IncidentCategory>('Traffic Delay');
  const [incSeverity, setIncSeverity] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [incDesc, setIncDesc] = useState('');
  const [incSubmitted, setIncSubmitted] = useState(false);

  // Employee Shift & Profile state
  const [shiftCheckedIn, setShiftCheckedIn] = useState(true);
  const [empRoleTitle, setEmpRoleTitle] = useState('Senior Dispatch Coordinator');
  const [notifySound, setNotifySound] = useState(true);

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const graph = snapshot?.graph;
  const nodes = graph?.nodes ?? [];
  const totalDeliveries = Math.max(0, nodes.length - 1);
  const qSol = snapshot?.quantumSolution.kind === 'routing' ? snapshot.quantumSolution : null;
  const cSol = snapshot?.classicalSolution.kind === 'routing' ? snapshot.classicalSolution : null;
  const routes = qSol?.routes ?? [];

  const activeTrucks = fleet.filter((v) => v.status === 'active');
  const qDist = qSol?.totalDistanceKm ?? 0;
  const cDist = cSol?.totalDistanceKm ?? 0;
  const savedKm = Math.max(0, cDist - qDist);
  const savedFuelInr =
    (savedKm / Math.max(0.5, fuelEfficiencyKmPerL)) * fuelPricePerL;
  const avgDistKm = activeTrucks.length > 0 ? qDist / activeTrucks.length : qDist;
  const onTimePct = lastSchedulingSummary?.onTimeRatePct ?? 100;

  const sharedProgress = peekSharedFleetProgress();
  const isRunning = fleetPlaying || simulateLiveMovement || status === 'annealing';

  const getTruckCardProps = (idx: number) => {
    const veh = fleet[idx];
    const truckKey = `T${idx + 1}`;
    const loc = truckLocations[truckKey];
    const route = routes[idx] ?? [];
    const cap = veh?.maxCapacity || qSol?.vehicleCapacity || 158;
    const usedUnits = route.reduce((s, nid) => s + (nodes[nid]?.demand ?? 0), 0);
    const hasCustom =
      loc &&
      (simulateLiveMovement ||
        loc.status !== 'At Depot' ||
        Math.abs(loc.lat - 17.7041) > 0.006);
    const liveStatus: TruckLiveStatus = hasCustom
      ? loc.status
      : isRunning && route.length > 0
        ? 'En Route'
        : veh?.status === 'maintenance'
          ? 'Loading'
          : 'At Depot';
    const progress =
      hasCustom && loc
        ? loc.progress
        : route.length > 0 && (isRunning || sharedProgress > 0)
          ? ((sharedProgress + idx * 0.13) % 1 + 1) % 1
          : 0;
    const currentStopIndex =
      hasCustom && loc
        ? loc.currentStopIndex
        : route.length > 0
          ? Math.min(route.length - 1, Math.floor(progress * route.length))
          : 0;

    return {
      truckKey,
      vehicleId: veh?.id ?? `TRUCK-${String(idx + 1).padStart(2, '0')}`,
      vehicleType: veh?.type ?? 'Heavy Freight',
      status: liveStatus,
      locationLabel: loc?.locationLabel ?? 'VIZAG-AP CORE',
      headingDeg: loc?.headingDeg ?? (idx * 37) % 360,
      usedUnits,
      maxCapacity: cap,
      totalStops: route.length,
      currentStopIndex,
      onClick: () => openTruckDrawer(truckKey),
    };
  };

  const handleIncidentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incDesc.trim()) return;
    addIncident({
      truckId: incTruckId,
      category: incCategory,
      severity: incSeverity,
      description: incDesc,
    });
    setIncDesc('');
    setIncSubmitted(true);
    setTimeout(() => setIncSubmitted(false), 2200);
  };

  // Predictive maintenance calculations derived from route lengths & utilization
  const maintenanceCards = fleet.slice(0, 6).map((veh, idx) => {
    const route = routes[idx] ?? [];
    const load = route.reduce((s, nid) => s + (nodes[nid]?.demand ?? 0), 0);
    const loadRatio = load / Math.max(1, veh.maxCapacity);
    const healthScore = Math.max(
      62,
      Math.round(98 - route.length * 2.5 - Math.max(0, loadRatio - 0.7) * 28)
    );
    const serviceFlag =
      veh.status === 'maintenance'
        ? 'Scheduled Bay Check'
        : healthScore < 80
          ? 'Tire & Brake Inspection Due'
          : 'Fuel & Engine Optimal';
    return { veh, truckKey: `T${idx + 1}`, healthScore, serviceFlag };
  });

  if (employeeTab === 'deliveries') {
    return <ShipmentsManagementView />;
  }

  if (employeeTab === 'live-tracking') {
    return (
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="flex-1 min-h-[320px] relative">
          <RouteLeafletMap />
        </div>
        <div className="w-full lg:w-[360px] shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] overflow-y-auto p-3.5 space-y-3 nexus-glass-panel">
          <div className="font-mono text-[11px] font-semibold uppercase text-[#00D8FF]">
            Live Fleet Beacons ({fleet.length})
          </div>
          {fleet.slice(0, 8).map((_, idx) => (
            <EmployeeTruckCard key={idx} {...getTruckCardProps(idx)} />
          ))}
        </div>
      </div>
    );
  }

  if (employeeTab === 'assigned-trucks') {
    return (
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--ink-primary)]">
              My Assigned Trucks ({fleet.length})
            </h2>
            <p className="font-mono text-[11px] text-[var(--ink-secondary)]">
              Circular capacity rings, heading vectors, and stop progress · Click any card for 3D details
            </p>
          </div>
          <Button
            type="button"
            onClick={() => setActiveSection('routing')}
            className="h-9 gap-2 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] text-white font-mono text-[11px]"
          >
            <Route className="h-3.5 w-3.5" />
            <span>Open Route Planner</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {fleet.map((_, idx) => (
            <EmployeeTruckCard key={idx} {...getTruckCardProps(idx)} />
          ))}
        </div>

        <LiveTruckLocationCard />
      </div>
    );
  }

  if (employeeTab === 'profile') {
    return (
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 max-w-4xl">
        <div className="nexus-glass-panel rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl border border-[#00D8FF]/50 bg-gradient-to-br from-[#0B2C7A] to-[#1E6BFF]/50 flex items-center justify-center">
              <User className="h-7 w-7 text-[#00D8FF]" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[var(--ink-primary)]">
                Darshan Yenni
              </h2>
              <p className="font-mono text-[11px] text-[#00D8FF]">{empRoleTitle}</p>
              <p className="font-mono text-[10.5px] text-[var(--ink-muted)] mt-0.5">
                Region: {scenario.region} · ID: NXS-EMP-104
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00E58F]/45 bg-[#00E58F]/15 px-3 py-1 font-mono text-[11px] font-semibold text-[#00E58F]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            On Active Shift
          </span>
        </div>

        <div className="nexus-glass-panel rounded-xl border p-5 space-y-3">
          <h3 className="font-mono text-[11px] font-semibold uppercase text-[var(--ink-primary)]">
            Role &amp; Dispatch Preferences
          </h3>
          <label className="block space-y-1 max-w-md">
            <span className="font-mono text-[10.5px] text-[var(--ink-secondary)]">
              Display Role Title
            </span>
            <input
              type="text"
              value={empRoleTitle}
              onChange={(e) => setEmpRoleTitle(e.target.value)}
              className="w-full h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 font-mono text-[11px] text-[var(--ink-primary)]"
            />
          </label>
        </div>
      </div>
    );
  }

  if (employeeTab === 'attendance') {
    return (
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 max-w-4xl">
        <div className="nexus-glass-panel rounded-xl border p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-[#00D8FF]">
              <CalendarClock className="h-3.5 w-3.5" />
              <span>SHIFT &amp; ATTENDANCE ROSTER</span>
            </div>
            <h2 className="font-display text-xl font-bold text-[var(--ink-primary)]">
              Visakhapatnam Day Shift · 08:00 – 20:00 IST
            </h2>
          </div>
          <Button
            type="button"
            onClick={() => setShiftCheckedIn((v) => !v)}
            className={cn(
              'h-9 font-mono text-[11px] font-semibold cursor-pointer',
              shiftCheckedIn
                ? 'bg-[#00C878] hover:bg-[#059669] text-[#04081A]'
                : 'bg-[#1E6BFF] hover:bg-[#1557D6] text-white'
            )}
          >
            {shiftCheckedIn ? 'Checked In (Active)' : 'Check In to Shift'}
          </Button>
        </div>
      </div>
    );
  }

  if (employeeTab === 'messages') {
    return (
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 max-w-4xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-[var(--ink-primary)]">
            Messages &amp; Incident Notifications ({incidents.length})
          </h2>
          <Button
            type="button"
            onClick={() => setEmployeeTab('maintenance')}
            className="h-8 rounded-lg bg-[#FF8C1A] hover:bg-[#EA580C] text-[#04081A] font-mono text-[11px] font-semibold cursor-pointer"
          >
            + Log Incident
          </Button>
        </div>

        <div className="space-y-2.5">
          {incidents.length === 0 ? (
            <div className="nexus-glass-panel rounded-xl border p-6 text-center font-mono text-[12px] text-[var(--ink-muted)]">
              No incidents logged yet. Log a breakdown or traffic delay in Maintenance Reports / Overview to notify Admin Portal.
            </div>
          ) : (
            incidents.map((inc) => (
              <div
                key={inc.id}
                className="nexus-glass-panel rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-mono text-[11.5px] font-semibold">
                    <span className="text-[#FF8C1A]">{inc.id}</span>
                    <span className="text-[var(--ink-primary)]">{inc.truckId}</span>
                    <span className="rounded-full border border-[#FF8C1A]/40 bg-[#FF8C1A]/15 px-2 py-0.5 text-[9.5px] text-[#FF8C1A]">
                      {inc.category} · {inc.severity}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[var(--ink-secondary)]">
                    {inc.description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => resolveIncident(inc.id)}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 font-mono text-[10.5px] font-semibold cursor-pointer',
                    inc.resolved
                      ? 'border-[#00E58F]/45 bg-[#00E58F]/15 text-[#00E58F]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)] hover:border-[#00E58F]'
                  )}
                >
                  {inc.resolved ? 'Resolved' : 'Mark Resolved'}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (employeeTab === 'maintenance') {
    return (
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
        <h2 className="font-display text-xl font-bold text-[var(--ink-primary)]">
          Predictive Maintenance &amp; Incident Reporting
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {maintenanceCards.map((m) => (
            <div key={m.veh.id} className="nexus-glass-panel rounded-xl border p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-display text-[14px] font-bold text-[var(--ink-primary)]">
                  {m.truckKey} · {m.veh.id}
                </span>
                <span
                  className={cn(
                    'font-tabular text-[12px] font-bold',
                    m.healthScore >= 85 ? 'text-[#00E58F]' : 'text-[#FF8C1A]'
                  )}
                >
                  {m.healthScore}% Health
                </span>
              </div>
              <div className="font-mono text-[10.5px] text-[var(--ink-secondary)]">
                {m.serviceFlag}
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#04081A]/80 overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full',
                    m.healthScore >= 85 ? 'bg-[#00E58F]' : 'bg-[#FF8C1A]'
                  )}
                  style={{ width: `${m.healthScore}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Incident Form */}
        <form
          onSubmit={handleIncidentSubmit}
          className="nexus-glass-panel rounded-xl border p-4 space-y-3 max-w-2xl"
        >
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-[#FF8C1A]">
            <ShieldAlert className="h-4 w-4" />
            <span>LOG NEW INCIDENT (NOTIFIES ADMIN PORTAL)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={incTruckId}
              onChange={(e) => setIncTruckId(e.target.value)}
              className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)]"
            >
              {fleet.map((_, i) => (
                <option key={i} value={`T${i + 1}`}>
                  T{i + 1}
                </option>
              ))}
            </select>
            <select
              value={incCategory}
              onChange={(e) => setIncCategory(e.target.value as IncidentCategory)}
              className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)]"
            >
              <option value="Traffic Delay">Traffic Delay</option>
              <option value="Breakdown">Breakdown</option>
              <option value="Shipment Issue">Shipment Issue</option>
              <option value="Road Closure">Road Closure</option>
            </select>
            <select
              value={incSeverity}
              onChange={(e) => setIncSeverity(e.target.value as 'High' | 'Medium' | 'Low')}
              className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)]"
            >
              <option value="High">High Severity</option>
              <option value="Medium">Medium Severity</option>
              <option value="Low">Low Severity</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={incDesc}
              onChange={(e) => setIncDesc(e.target.value)}
              placeholder="Describe issue (e.g., NH-16 lane block near Anakapalli)..."
              className="flex-1 h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 font-mono text-[11px] text-[var(--ink-primary)]"
            />
            <Button
              type="submit"
              className="h-9 bg-[#FF8C1A] hover:bg-[#EA580C] text-[#04081A] font-mono text-[11px] font-semibold cursor-pointer"
            >
              Submit Report
            </Button>
          </div>
          {incSubmitted && (
            <div className="font-mono text-[11px] text-[#00E58F]">
              Incident logged and broadcast to Admin Control Tower!
            </div>
          )}
        </form>
      </div>
    );
  }

  if (employeeTab === 'settings') {
    return (
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 max-w-3xl">
        <div className="nexus-glass-panel rounded-xl border p-5 space-y-4">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-[var(--ink-primary)]">
            <Settings className="h-4.5 w-4.5 text-[#00D8FF]" />
            <span>Employee Fuel &amp; Telemetry Preferences</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[11px]">
            <label className="space-y-1">
              <span className="text-[var(--ink-secondary)]">Diesel Price (₹ / L)</span>
              <input
                type="number"
                value={fuelPricePerL}
                onChange={(e) => setFuelPricePerL(Number(e.target.value) || 104.11)}
                className="w-full h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[var(--ink-primary)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--ink-secondary)]">Fleet Efficiency (km / L)</span>
              <input
                type="number"
                step="0.5"
                value={fuelEfficiencyKmPerL}
                onChange={(e) => setFuelEfficiencyKmPerL(Number(e.target.value) || 6.5)}
                className="w-full h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[var(--ink-primary)]"
              />
            </label>
          </div>
          <label className="inline-flex items-center gap-2 font-mono text-[11px] text-[var(--ink-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={notifySound}
              onChange={(e) => setNotifySound(e.target.checked)}
            />
            <span>Enable high-priority disruption alerts in Control Tower Feed</span>
          </label>
        </div>
      </div>
    );
  }

  // Default: 'overview' (and 'analytics' focuses the analytics & smart tools view cleanly)
  const previewTruck = getTruckCardProps(0);

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-5">
      {/* 1. Top 4 Glowing KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="nexus-kpi-trucks rounded-xl p-4 flex items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#BAE6FD]">
              Assigned Trucks
            </div>
            <div className="font-tabular text-2xl font-bold text-white mt-0.5">
              {activeTrucks.length}/{fleet.length}
            </div>
            <div className="font-mono text-[10px] text-[#BAE6FD]/90 mt-0.5">
              {params.assetCount} active route units
            </div>
          </div>
          <Truck className="h-6 w-6 text-[#60A5FA] shrink-0" />
        </div>

        <div className="nexus-kpi-deliveries rounded-xl p-4 flex items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#DDD6FE]">
              Pending Deliveries
            </div>
            <div className="font-tabular text-2xl font-bold text-white mt-0.5">
              {totalDeliveries}
            </div>
            <div className="font-mono text-[10px] text-[#E9D5FF]/90 mt-0.5">
              {scenario.region}
            </div>
          </div>
          <MapPin className="h-6 w-6 text-[#C4B5FD] shrink-0" />
        </div>

        <div className="nexus-kpi-distance rounded-xl p-4 flex items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#BAE6FD]">
              Avg Distance
            </div>
            <div className="font-tabular text-2xl font-bold text-white mt-0.5">
              {avgDistKm.toFixed(1)} km
            </div>
            <div className="font-mono text-[10px] text-[#00D8FF] mt-0.5">
              Saves {formatINR(savedFuelInr)} fuel
            </div>
          </div>
          <Route className="h-6 w-6 text-[#00D8FF] shrink-0" />
        </div>

        <div className="nexus-kpi-ontime rounded-xl p-4 flex items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#A7F3D0]">
              On-Time %
            </div>
            <div className="font-tabular text-2xl font-bold text-white mt-0.5">
              {onTimePct.toFixed(1)}%
            </div>
            <div className="font-mono text-[10px] text-[#00E58F] mt-0.5">
              {disruptions.length} active disruptions
            </div>
          </div>
          <CheckCircle2 className="h-6 w-6 text-[#00E58F] shrink-0" />
        </div>
      </div>

      {/* 2. Embedded Live Tracking Map Card + Floating Active Truck Tooltip */}
      <div className="nexus-glass-panel rounded-xl border overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
            <Navigation className="h-3.5 w-3.5 text-[#00D8FF]" />
            <span>LIVE TRACKING CORRIDOR (SIMULATED TELEMETRY)</span>
          </div>
          <button
            type="button"
            onClick={() => setEmployeeTab('live-tracking')}
            className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#00D8FF] hover:underline cursor-pointer"
          >
            <span>Expand Map</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="relative h-[260px] w-full">
          <RouteLeafletMap />

          {/* Floating Active Truck Tooltip Overlay */}
          <div className="absolute bottom-3 left-3 z-[460] nexus-glass-panel rounded-xl border border-[#00D8FF]/45 p-3 shadow-2xl max-w-[300px] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-[13px] font-bold text-[var(--ink-primary)]">
                {previewTruck.truckKey} · {previewTruck.vehicleId}
              </span>
              <span className="rounded-full border border-[#00E58F]/45 bg-[#00E58F]/15 px-2 py-0.5 font-mono text-[9px] font-semibold text-[#00E58F]">
                Simulated GPS
              </span>
            </div>
            <div className="font-mono text-[10.5px] text-[var(--ink-secondary)] truncate">
              {previewTruck.locationLabel} · Stop #{previewTruck.currentStopIndex + 1} of{' '}
              {previewTruck.totalStops}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => trackTruckLive(previewTruck.truckKey)}
                className="h-7 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] px-2.5 font-mono text-[10px] font-semibold text-white cursor-pointer"
              >
                Track
              </button>
              <button
                type="button"
                onClick={() => openTruckDrawer(previewTruck.truckKey)}
                className="h-7 rounded-lg border border-[#00D8FF]/45 bg-[#04081A]/75 px-2.5 font-mono text-[10px] font-semibold text-[#00D8FF] hover:bg-[#1E6BFF]/20 cursor-pointer"
              >
                View Details →
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Simple, High-Clarity Assigned Truck Cards (Capacity Ring + Direction Circle + Stop #) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-primary)]">
            My Assigned Trucks (Capacity Ring · Direction · Stop Progress)
          </h3>
          <button
            type="button"
            onClick={() => setEmployeeTab('assigned-trucks')}
            className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#00D8FF] hover:underline cursor-pointer"
          >
            <span>All {fleet.length} Trucks</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {fleet.slice(0, 4).map((_, idx) => (
            <EmployeeTruckCard key={idx} {...getTruckCardProps(idx)} />
          ))}
        </div>
      </section>

      {/* 4. Bottom Overview Widgets: Fleet Performance + Delivery Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Fleet Performance Ring Gauge */}
        <div className="nexus-glass-panel rounded-xl border p-4 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-mono text-[10.5px] font-semibold uppercase text-[#00E58F]">
              Fleet Performance
            </div>
            <div className="font-tabular text-2xl font-bold text-[var(--ink-primary)]">
              {onTimePct.toFixed(1)}%
            </div>
            <div className="font-mono text-[10.5px] text-[var(--ink-secondary)]">
              On-time wave compliance · {activeTrucks.length} active units
            </div>
          </div>
          <svg width="76" height="76" viewBox="0 0 76 76" className="shrink-0" aria-hidden="true">
            <circle cx="38" cy="38" r="30" fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="7" />
            <circle
              cx="38"
              cy="38"
              r="30"
              fill="none"
              stroke="#00E58F"
              strokeWidth="7"
              strokeDasharray={`${Math.round((onTimePct / 100) * 188.5)} 188.5`}
              strokeLinecap="round"
              transform="rotate(-90 38 38)"
            />
          </svg>
        </div>

        {/* Delivery Analytics Multi-Line Chart */}
        <div className="lg:col-span-2 nexus-glass-panel rounded-xl border p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase text-[var(--ink-primary)]">
              Delivery Analytics (On Time / In Transit / Delayed)
            </span>
            <div className="flex items-center gap-3 font-mono text-[10px]">
              <span className="text-[#00E58F]">● On Time</span>
              <span className="text-[#00D8FF]">● In Transit</span>
              <span className="text-[#FF8C1A]">● Delayed</span>
            </div>
          </div>
          <svg viewBox="0 0 420 96" className="w-full h-24" aria-hidden="true">
            <line x1="0" y1="24" x2="420" y2="24" stroke="rgba(56,189,248,0.12)" strokeWidth="1" />
            <line x1="0" y1="54" x2="420" y2="54" stroke="rgba(56,189,248,0.12)" strokeWidth="1" />
            <line x1="0" y1="84" x2="420" y2="84" stroke="rgba(56,189,248,0.12)" strokeWidth="1" />
            <path
              d="M 10 68 Q 85 52, 150 40 T 285 26 T 410 14"
              fill="none"
              stroke="#00E58F"
              strokeWidth="2.4"
            />
            <path
              d="M 10 48 Q 95 36, 165 44 T 300 34 T 410 30"
              fill="none"
              stroke="#00D8FF"
              strokeWidth="2.2"
            />
            <path
              d="M 10 78 Q 100 72, 175 76 T 305 80 T 410 82"
              fill="none"
              stroke="#FF8C1A"
              strokeWidth="2"
              strokeDasharray="4 3"
            />
          </svg>
        </div>
      </div>

      {/* 5. Active Trucks 3D Status Strip */}
      <ActiveTrucksStrip />

      {/* 6. Smart Operations Tools (4 Interactive Business Feature Cards) */}
      <section className="space-y-3">
        <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[#00D8FF]">
          Smart Operations Tools
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: AI Employee Assistant */}
          <div className="nexus-glass-panel rounded-xl border p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-[#00D8FF]">
                <Bot className="h-4 w-4" />
                <span>AI EMPLOYEE ASSISTANT</span>
              </div>
              <p className="text-[12px] text-[var(--ink-secondary)]">
                Ask instant operational questions backed by live fleet capacity, delayed beacons, and route stops.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => setAiAssistantOpen(true)}
              className="w-fit h-8 gap-1.5 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] text-white font-mono text-[11px] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Open AI Assistant Chat</span>
            </Button>
          </div>

          {/* Card 2: Predictive Maintenance */}
          <div className="nexus-glass-panel rounded-xl border p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold text-[#C4B5FD]">
                  <Wrench className="h-4 w-4" />
                  <span>PREDICTIVE MAINTENANCE</span>
                </span>
                <button
                  type="button"
                  onClick={() => setEmployeeTab('maintenance')}
                  className="font-mono text-[10px] text-[#00D8FF] hover:underline cursor-pointer"
                >
                  Full Report →
                </button>
              </div>
              <div className="space-y-1.5">
                {maintenanceCards.slice(0, 2).map((m) => (
                  <div
                    key={m.veh.id}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/70 px-2.5 py-1.5 font-mono text-[10.5px]"
                  >
                    <span className="text-[var(--ink-primary)]">
                      {m.truckKey} · {m.serviceFlag}
                    </span>
                    <span
                      className={
                        m.healthScore >= 85
                          ? 'text-[#00E58F] font-semibold'
                          : 'text-[#FF8C1A] font-semibold'
                      }
                    >
                      {m.healthScore}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Card 3: AI Route Recommendations */}
          <div className="nexus-glass-panel rounded-xl border p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-[#00E58F]">
                <Route className="h-4 w-4" />
                <span>AI ROUTE RECOMMENDATIONS</span>
              </div>
              <div className="font-mono text-[11px] text-[var(--ink-secondary)]">
                Classical: <b className="text-[#FF8C1A]">{cDist.toFixed(1)} km</b> vs. Quantum:{' '}
                <b className="text-[#00D8FF]">{qDist.toFixed(1)} km</b> · Save{' '}
                <b className="text-[#00E58F]">{formatINR(savedFuelInr)}</b>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => {
                setComparisonMode('quantum');
                setActiveSection('routing');
                igniteAnneal();
              }}
              className="w-fit h-8 gap-1.5 rounded-lg bg-[#00C878] hover:bg-[#059669] text-[#04081A] font-mono text-[11px] font-semibold cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Apply Quantum Route</span>
            </Button>
          </div>

          {/* Card 4: Quick Incident Reporting */}
          <form
            onSubmit={handleIncidentSubmit}
            className="nexus-glass-panel rounded-xl border p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold text-[#FF8C1A]">
                <AlertTriangle className="h-4 w-4" />
                <span>INCIDENT REPORTING</span>
              </span>
              <span className="font-tabular text-[10px] text-[var(--ink-muted)]">
                {incidents.length} logged
              </span>
            </div>
            <div className="flex gap-2">
              <select
                aria-label="Incident Truck"
                value={incTruckId}
                onChange={(e) => setIncTruckId(e.target.value)}
                className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 font-mono text-[10.5px] text-[var(--ink-primary)]"
              >
                {fleet.slice(0, 14).map((_, i) => (
                  <option key={i} value={`T${i + 1}`}>
                    T{i + 1}
                  </option>
                ))}
              </select>
              <select
                aria-label="Incident Category"
                value={incCategory}
                onChange={(e) => setIncCategory(e.target.value as IncidentCategory)}
                className="flex-1 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 font-mono text-[10.5px] text-[var(--ink-primary)]"
              >
                <option value="Traffic Delay">Traffic Delay</option>
                <option value="Breakdown">Breakdown</option>
                <option value="Shipment Issue">Shipment Issue</option>
                <option value="Road Closure">Road Closure</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={incDesc}
                onChange={(e) => setIncDesc(e.target.value)}
                placeholder="Log breakdown, delay, or issue..."
                className="flex-1 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[10.5px] text-[var(--ink-primary)]"
              />
              <Button
                type="submit"
                className="h-8 bg-[#FF8C1A] hover:bg-[#EA580C] text-[#04081A] font-mono text-[10.5px] font-semibold px-3 cursor-pointer"
              >
                Report
              </Button>
            </div>
            {incSubmitted && (
              <div className="font-mono text-[10px] text-[#00E58F]">
                Incident logged &amp; Admin Portal notified!
              </div>
            )}
          </form>
        </div>
      </section>
    </div>
  );
}
