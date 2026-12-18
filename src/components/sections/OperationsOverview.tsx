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
import { LiveTruckLocationCard } from '@/components/sections/LiveTruckLocationCard';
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

        {/* Live KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px]">Shipments &amp; Demand</span>
              <ParcelIcon className="h-4 w-4 text-[var(--accent-quantum)]" />
            </div>
            <div className="font-tabular text-2xl font-medium text-[var(--ink-primary)]">
              {totalShipments} <span className="text-sm text-[var(--ink-muted)]">/ {totalDemand}u</span>
            </div>
            <div className="font-mono text-[11px] text-[var(--ink-muted)]">
              Active delivery stops &amp; load
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px]">Fleet &amp; Utilization</span>
              <TruckIcon className="h-4 w-4 text-[var(--accent-ground)]" />
            </div>
            <div className="font-tabular text-2xl font-medium text-[var(--ink-primary)]">
              {activeVehicles.length}/{fleet.length}{' '}
              <span className="text-sm text-[var(--ink-muted)]">({fleetUtilPct.toFixed(0)}%)</span>
            </div>
            <div className="font-tabular text-[11px] text-[var(--ink-muted)]">
              {totalFleetCap}u total active capacity
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px]">Hubs &amp; Dock Health</span>
              <WarehouseIcon className="h-4 w-4 text-[var(--accent-warehouse)]" />
            </div>
            <div className="font-tabular text-2xl font-medium text-[var(--ink-primary)]">
              {activeHubCount}/{graph?.candidateHubs.length ?? 0}{' '}
              <span
                className={
                  dockHealth && dockHealth.dockConflicts > 0
                    ? 'text-xs font-mono text-[var(--accent-warning)]'
                    : 'text-xs font-mono text-[var(--accent-ground)]'
                }
              >
                {dockHealth
                  ? dockHealth.dockConflicts === 0
                    ? '· Docks Conflict-Free'
                    : `· ${dockHealth.dockConflicts} Dock Conflicts`
                  : ''}
              </span>
            </div>
            <div className="font-tabular text-[11px] text-[var(--ink-muted)]">
              {dockHealth
                ? `${dockHealth.dockCount} docks · ${dockHealth.onTimeRatePct.toFixed(0)}% on-time wave rate`
                : 'Active regional facilities'}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px]">Fuel Cost &amp; Savings (INR)</span>
              <AnalyticsIcon className="h-4 w-4 text-[var(--accent-ground)]" />
            </div>
            <div className="font-tabular text-xl font-medium text-[var(--accent-ground)]">
              {quantumFuelInr > 0 ? (
                <>
                  {formatINR(quantumFuelInr)}{' '}
                  <span className="text-xs text-[var(--ink-muted)]">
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
            <div className="flex flex-wrap items-center gap-2 font-tabular text-[11px] text-[var(--ink-muted)]">
              {classicalFuelInr > 0 ? (
                <span>CL {formatINR(classicalFuelInr)} · {disruptions.length} chaos</span>
              ) : (
                <span>{disruptions.length} disruptions</span>
              )}
              {capViolations > 0 && (
                <span className="inline-flex items-center gap-1 text-[var(--accent-disruption)] font-medium">
                  <DisruptionIcon className="h-3 w-3" />
                  {capViolations} cap over
                </span>
              )}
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
                  <div
                    key={veh.id}
                    className="px-4 py-2 flex items-center justify-between gap-2 font-tabular text-[11px]"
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
                  </div>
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

        {/* Prototype Footer */}
        <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[var(--ink-muted)]">
          <span>NEXUS — Client-side quantum-inspired logistics optimization prototype</span>
          <span>Simulated Annealing &amp; Bifurcation run locally in Web Workers</span>
        </div>
      </div>
    </div>
  );
}
