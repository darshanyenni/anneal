import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Pause, Play, Plus, RotateCcw, Upload } from 'lucide-react';
import {
  AnalyticsIcon,
  CustomerPinIcon,
  DisruptionIcon,
  DockDoorIcon,
  ParcelIcon,
  RoutePathIcon,
  TruckIcon,
  WarehouseIcon,
} from '@/components/icons/LogisticsIcons';
import { RouteLeafletMap } from '@/components/map/RouteLeafletMap';
import { ActiveTrucksStrip } from '@/components/sections/ActiveTrucksStrip';
import { LiveTruckLocationCard } from '@/components/sections/LiveTruckLocationCard';
import { OperationsCommandSections } from '@/components/sections/OperationsCommandSections';
import { TabularCounter } from '@/components/custom/TabularCounter';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SchedulingBifurcationSolver } from '@/engine/solvers/schedulingBifurcation';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { formatINR } from '@/utils/currency';

export function OperationsOverview() {
  const {
    scenario,
    domain,
    status,
    fleetPlaying,
    params,
    telemetry,
    disruptions,
    fleet,
    datasetSource,
    fuelPricePerL,
    fuelEfficiencyKmPerL,
    lastRoutingSummary,
    lastSchedulingSummary,
    setActiveSection,
    igniteAnneal,
    pauseAnneal,
    resetSimulation,
    openTruckDrawer,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const isAnnealing = status === 'annealing' || fleetPlaying;
  const graph = snapshot?.graph;
  const nodes = graph?.nodes ?? [];
  const totalShipments = Math.max(0, nodes.length - 1);
  const totalDemand = nodes.slice(1).reduce((s, n) => s + n.demand, 0);

  const activeVehicles = fleet.filter((v) => v.status === 'active');
  const totalFleetCap = activeVehicles.reduce((s, v) => s + v.maxCapacity, 0);
  const fleetUtilPct =
    totalFleetCap > 0 ? Math.min(999, (totalDemand / totalFleetCap) * 100) : 0;

  const qRoute =
    snapshot?.quantumSolution.kind === 'routing' ? snapshot.quantumSolution : null;
  const cRoute =
    snapshot?.classicalSolution.kind === 'routing' ? snapshot.classicalSolution : null;
  const qHub =
    snapshot?.quantumSolution.kind === 'warehouse' ? snapshot.quantumSolution : null;
  const capViolations = qRoute?.capacityViolations ?? 0;

  const eff = Math.max(0.5, fuelEfficiencyKmPerL);
  const cDist =
    cRoute?.totalDistanceKm ??
    lastRoutingSummary?.classicalDistanceKm ??
    telemetry.distanceKm ??
    0;
  const qDist =
    qRoute?.totalDistanceKm ??
    lastRoutingSummary?.quantumDistanceKm ??
    telemetry.distanceKm ??
    0;
  const classicalFuelInr = (cDist / eff) * fuelPricePerL;
  const quantumFuelInr = (qDist / eff) * fuelPricePerL;
  const fuelSavingsInr = Math.max(0, classicalFuelInr - quantumFuelInr);

  const dockHealth = useMemo(() => {
    if (snapshot?.quantumSolution.kind === 'scheduling') {
      return {
        dockConflicts: snapshot.quantumSolution.dockConflicts,
        onTimeRatePct: snapshot.quantumSolution.onTimeRatePct,
        dockCount: graph?.docks.length ?? 0,
      };
    }
    if (lastSchedulingSummary) return lastSchedulingSummary;
    if (!graph || graph.docks.length === 0) return null;
    const schedSolver = new SchedulingBifurcationSolver(graph);
    let res = schedSolver.step(0, params.gamma, params.temperature);
    for (let i = 1; i <= 16; i++) {
      res = schedSolver.step(i, params.gamma, params.temperature);
    }
    return {
      dockConflicts: res.solution.dockConflicts,
      onTimeRatePct: res.solution.onTimeRatePct,
      dockCount: graph.docks.length,
    };
  }, [snapshot, lastSchedulingSummary, graph, params.gamma, params.temperature]);

  const activeHubCount = qHub
    ? qHub.activeHubIds.length
    : Math.min(graph?.candidateHubs.length ?? 0, Math.round(params.assetCount * 0.75));

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--bg-canvas)] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
                Operations Overview
              </h1>
              <Badge
                variant="outline"
                className="rounded border-[var(--border-hairline)] bg-[var(--bg-recessed)] font-mono text-[10px] text-[var(--ink-secondary)]"
              >
                {datasetSource.kind === 'uploaded'
                  ? `Uploaded: ${datasetSource.filename}`
                  : `Demo: ${scenario.name}`}
              </Badge>
            </div>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              {scenario.region} · Active solver domain: {domain}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              onClick={isAnnealing ? pauseAnneal : igniteAnneal}
              className="h-9 gap-2 rounded-md bg-[var(--accent-quantum)] hover:opacity-90 text-white font-mono text-[11px] font-medium px-3.5 cursor-pointer"
            >
              {isAnnealing ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  <span>Pause Solver</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Run Solver</span>
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={resetSimulation}
              className="h-9 gap-2 rounded-md border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] font-mono text-[11px] px-3 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </Button>
          </div>
        </div>

        {/* Live 3D Gradient KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="nexus-kpi-trucks rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px] text-[#BAE6FD]">Total Trucks &amp; Fleet</span>
              <TruckIcon className="h-4 w-4 text-[#60A5FA]" />
            </div>
            <div className="font-tabular text-2xl font-semibold text-white">
              {activeVehicles.length}/{fleet.length}{' '}
              <span className="text-sm text-[#BAE6FD]">({fleetUtilPct.toFixed(0)}%)</span>
            </div>
            <div className="font-tabular text-[11px] text-[#BAE6FD]/90">
              {totalFleetCap}u total active capacity
            </div>
          </div>

          <div className="nexus-kpi-deliveries rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px] text-[#DDD6FE]">Total Deliveries &amp; Load</span>
              <ParcelIcon className="h-4 w-4 text-[#C4B5FD]" />
            </div>
            <div className="font-tabular text-2xl font-semibold text-white">
              {totalShipments} <span className="text-sm text-[#DDD6FE]">/ {totalDemand}u</span>
            </div>
            <div className="font-mono text-[11px] text-[#E9D5FF]/90">
              Active delivery stops &amp; cargo
            </div>
          </div>

          <div className="nexus-kpi-distance rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px] text-[#BAE6FD]">Distance &amp; Fuel (INR)</span>
              <AnalyticsIcon className="h-4 w-4 text-[#00D8FF]" />
            </div>
            <div className="font-tabular text-xl font-semibold text-white">
              {quantumFuelInr > 0 ? (
                <>
                  {formatINR(quantumFuelInr)}{' '}
                  <span className="text-xs text-[#00E58F]">
                    (−{formatINR(fuelSavingsInr)})
                  </span>
                </>
              ) : (
                <TabularCounter
                  value={telemetry.energyReductionPct}
                  decimals={1}
                  suffix="% Gain"
                  placeholder="—"
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 font-tabular text-[11px] text-[#BAE6FD]/90">
              {classicalFuelInr > 0 ? (
                <span>
                  CL {formatINR(classicalFuelInr)} ·{' '}
                  {lastRoutingSummary ? `${lastRoutingSummary.quantumDistanceKm.toFixed(0)} km` : `${disruptions.length} chaos`}
                </span>
              ) : (
                <span>{disruptions.length} disruptions</span>
              )}
              {capViolations > 0 && (
                <span className="inline-flex items-center gap-1 text-[#EF4444] font-medium">
                  <DisruptionIcon className="h-3 w-3" />
                  {capViolations} cap over
                </span>
              )}
            </div>
          </div>

          <div className="nexus-kpi-ontime rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px] text-[#A7F3D0]">On-Time &amp; Hub Health</span>
              <WarehouseIcon className="h-4 w-4 text-[#00E58F]" />
            </div>
            <div className="font-tabular text-2xl font-semibold text-white">
              {dockHealth ? `${dockHealth.onTimeRatePct.toFixed(0)}%` : '100%'}{' '}
              <span
                className={
                  dockHealth && dockHealth.dockConflicts > 0
                    ? 'text-xs font-mono text-[#FF8C1A]'
                    : 'text-xs font-mono text-[#00E58F]'
                }
              >
                {dockHealth
                  ? dockHealth.dockConflicts === 0
                    ? '· Conflict-Free'
                    : `· ${dockHealth.dockConflicts} Conflicts`
                  : ''}
              </span>
            </div>
            <div className="font-tabular text-[11px] text-[#A7F3D0]/90">
              {activeHubCount}/{graph?.candidateHubs.length ?? 0} hubs ·{' '}
              {dockHealth ? `${dockHealth.dockCount} bays synced` : 'Active facilities'}
            </div>
          </div>
        </div>

        {/* Functional Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setActiveSection('shipments')}
            className="h-8 gap-1.5 font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
            <span>Add New Shipment</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setActiveSection('datasets')}
            className="h-8 gap-1.5 font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-[var(--accent-warehouse)]" />
            <span>Upload CSV Dataset</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setActiveSection('routing')}
            className="h-8 gap-1.5 font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer"
          >
            <RoutePathIcon className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
            <span>Open Route Planner</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setActiveSection('warehouse')}
            className="h-8 gap-1.5 font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer"
          >
            <WarehouseIcon className="h-3.5 w-3.5 text-[var(--accent-warehouse)]" />
            <span>Inspect Warehouse Network</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setActiveSection('scheduling')}
            className="h-8 gap-1.5 font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer"
          >
            <DockDoorIcon className="h-3.5 w-3.5 text-[var(--accent-bifurcation)]" />
            <span>Open Dock Schedule</span>
          </Button>
        </div>

        {/* 5 Structured Operations Headings */}
        <OperationsCommandSections snapshot={snapshot} />

        {/* 4-Card 3D Active Trucks Strip (Click any card -> 3D Truck Details Drawer) */}
        <ActiveTrucksStrip />

        {/* Shared Live Truck Location Control Card (Simulated Telemetry) */}
        <LiveTruckLocationCard />

        {/* Fleet & Warehouse Readiness Summary Table */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                <TruckIcon className="h-4 w-4 text-[var(--accent-ground)]" />
                <span>Vehicle Readiness</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('fleet')}
                className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--accent-quantum)] hover:underline cursor-pointer"
              >
                <span>Manage Fleet</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="max-h-[240px] overflow-y-auto divide-y divide-[var(--border-hairline)]">
              {fleet.slice(0, 10).map((veh, idx) => {
                const route = qRoute?.routes[idx] ?? [];
                const load = route.reduce(
                  (s, nid) => s + (nodes[nid]?.demand ?? 0),
                  0
                );
                const headroom = veh.maxCapacity - load;
                return (
                  <button
                    key={veh.id}
                    type="button"
                    onClick={() => openTruckDrawer(`T${idx + 1}`)}
                    className="w-full px-4 py-2 flex items-center justify-between gap-2 font-tabular text-[11px] hover:bg-[var(--bg-recessed)]/70 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-[var(--ink-primary)]">{veh.id}</span>
                      <span className="text-[var(--ink-muted)] truncate">{veh.type}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[var(--ink-secondary)]">
                        {route.length} stops
                      </span>
                      <span
                        className={
                          veh.status === 'maintenance'
                            ? 'text-[var(--accent-warning)]'
                            : headroom < 0
                              ? 'text-[var(--accent-disruption)] font-semibold'
                              : 'text-[var(--accent-ground)]'
                        }
                      >
                        {veh.status === 'maintenance'
                          ? 'Maintenance'
                          : `${headroom}u left`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                <WarehouseIcon className="h-4 w-4 text-[var(--accent-warehouse)]" />
                <span>Hub Readiness</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('warehouse')}
                className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--accent-quantum)] hover:underline cursor-pointer"
              >
                <span>Inspect Hubs</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="max-h-[240px] overflow-y-auto divide-y divide-[var(--border-hairline)]">
              {(graph?.candidateHubs ?? []).slice(0, 10).map((hub) => {
                const isActive = qHub ? qHub.activeHubIds.includes(hub.id) : true;
                const load = qHub ? (qHub.hubLoads[hub.id] ?? 0) : 0;
                const pct = Math.round((load / Math.max(1, hub.capacity)) * 100);
                return (
                  <div
                    key={hub.id}
                    className="px-4 py-2 flex items-center justify-between gap-2 font-tabular text-[11px]"
                  >
                    <div className="flex items-center gap-2">
                      <CustomerPinIcon className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                      <span className="font-medium text-[var(--ink-primary)]">{hub.label}</span>
                    </div>
                    <span
                      className={
                        !isActive
                          ? 'text-[var(--ink-muted)]'
                          : pct > 95
                            ? 'text-[var(--accent-disruption)] font-semibold'
                            : 'text-[var(--accent-warehouse)]'
                      }
                    >
                      {qHub
                        ? isActive
                          ? `${pct}% (${load}/${hub.capacity}u)`
                          : 'Standby'
                        : `Cap ${hub.capacity}u`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live Network Map Preview + Fleet Performance & Delivery Analytics */}
        <div className="nexus-glass-panel rounded-xl border overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
              LIVE NETWORK CORRIDOR MAP (CLICK ANY TRUCK FOR 3D DETAILS)
            </span>
            <button
              type="button"
              onClick={() => setActiveSection('routing')}
              className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#00D8FF] hover:underline cursor-pointer"
            >
              <span>Open 01 Route Planner</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="h-[240px] w-full relative">
            <RouteLeafletMap />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="nexus-glass-panel rounded-xl border p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-mono text-[10.5px] font-semibold uppercase text-[#00E58F]">
                Fleet Performance
              </div>
              <div className="font-tabular text-2xl font-bold text-[var(--ink-primary)]">
                {dockHealth ? `${dockHealth.onTimeRatePct.toFixed(1)}%` : '100.0%'}
              </div>
              <div className="font-mono text-[10.5px] text-[var(--ink-secondary)]">
                On-time SLA · {activeVehicles.length} active trucks
              </div>
            </div>
            <svg width="72" height="72" viewBox="0 0 72 72" className="shrink-0" aria-hidden="true">
              <circle cx="36" cy="36" r="28" fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="7" />
              <circle
                cx="36"
                cy="36"
                r="28"
                fill="none"
                stroke="#00E58F"
                strokeWidth="7"
                strokeDasharray={`${Math.round(((dockHealth?.onTimeRatePct ?? 100) / 100) * 175.9)} 175.9`}
                strokeLinecap="round"
                transform="rotate(-90 36 36)"
              />
            </svg>
          </div>

          <div className="lg:col-span-2 nexus-glass-panel rounded-xl border p-4 space-y-2">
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
            <svg viewBox="0 0 420 88" className="w-full h-22" aria-hidden="true">
              <line x1="0" y1="20" x2="420" y2="20" stroke="rgba(56,189,248,0.12)" strokeWidth="1" />
              <line x1="0" y1="48" x2="420" y2="48" stroke="rgba(56,189,248,0.12)" strokeWidth="1" />
              <line x1="0" y1="76" x2="420" y2="76" stroke="rgba(56,189,248,0.12)" strokeWidth="1" />
              <path d="M 10 64 Q 85 50, 150 38 T 285 24 T 410 12" fill="none" stroke="#00E58F" strokeWidth="2.4" />
              <path d="M 10 46 Q 95 34, 165 42 T 300 32 T 410 28" fill="none" stroke="#00D8FF" strokeWidth="2.2" />
              <path d="M 10 74 Q 100 68, 175 72 T 305 76 T 410 78" fill="none" stroke="#FF8C1A" strokeWidth="2" strokeDasharray="4 3" />
            </svg>
          </div>
        </div>

        {/* Prototype Footer */}
        <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[var(--ink-muted)]">
          <span>NEXUS — Client-side quantum-inspired logistics optimization prototype</span>
          <span>Simulated Annealing &amp; Bifurcation run locally in Web Workers</span>
        </div>
      </div>
    </div>
  );
}
