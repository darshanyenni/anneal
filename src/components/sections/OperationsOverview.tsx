import { useEffect, useState } from 'react';
import { ArrowRight, Pause, Play, RotateCcw } from 'lucide-react';
import {
  AnalyticsIcon,
  CustomerPinIcon,
  DisruptionIcon,
  DockDoorIcon,
  RoutePathIcon,
  TruckIcon,
  WarehouseIcon,
} from '@/components/icons/LogisticsIcons';
import { TabularCounter } from '@/components/custom/TabularCounter';
import { Button } from '@/components/ui/button';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';

export function OperationsOverview() {
  const {
    scenario,
    domain,
    status,
    params,
    telemetry,
    disruptions,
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

  const isAnnealing = status === 'annealing';
  const activeModeLabel =
    domain === 'routing'
      ? '01 Route Optimization'
      : domain === 'warehouse'
        ? '02 Hub & Warehouse Lattice'
        : '03 Dock & Wave Schedule';

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--bg-canvas)] p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div className="space-y-1">
            <h1 className="font-display text-xl font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
              Operations Overview
            </h1>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              {scenario.name} ({scenario.region}) · Active solver: {activeModeLabel}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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

        {/* Live Computed Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px]">Active Network</span>
              <CustomerPinIcon className="h-4 w-4 text-[var(--ink-muted)]" />
            </div>
            <div className="font-tabular text-2xl font-medium text-[var(--ink-primary)]">
              {params.nodeScale}
            </div>
            <div className="font-tabular text-[11px] text-[var(--ink-muted)]">
              {params.assetCount} active vehicles / hubs / docks
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px]">Energy Delta</span>
              <AnalyticsIcon className="h-4 w-4 text-[var(--accent-ground)]" />
            </div>
            <div className="font-tabular text-2xl font-medium text-[var(--accent-ground)]">
              <TabularCounter
                value={telemetry.energyReductionPct}
                decimals={1}
                suffix="%"
                placeholder="—"
              />
            </div>
            <div className="font-tabular text-[11px] text-[var(--ink-muted)]">
              {telemetry.classicalCost !== null && telemetry.quantumCost !== null
                ? `CL ${telemetry.classicalCost.toFixed(0)} → Q ${telemetry.quantumCost.toFixed(0)}`
                : 'Awaiting solver run'}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px]">Solver Sweeps</span>
              <TruckIcon className="h-4 w-4 text-[var(--accent-quantum)]" />
            </div>
            <div className="font-tabular text-2xl font-medium text-[var(--ink-primary)]">
              {telemetry.iteration}/{telemetry.maxIterations}
            </div>
            <div className="font-mono text-[11px] text-[var(--ink-muted)]">
              Status: {status}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <span className="font-mono text-[11px]">Disruptions</span>
              <DisruptionIcon
                className={
                  disruptions.length > 0
                    ? 'h-4 w-4 text-[var(--accent-disruption)]'
                    : 'h-4 w-4 text-[var(--ink-muted)]'
                }
              />
            </div>
            <div className="font-tabular text-2xl font-medium text-[var(--ink-primary)]">
              {disruptions.length}
            </div>
            <div className="font-tabular text-[11px] text-[var(--ink-muted)]">
              {snapshot?.lastRecovery
                ? `Recovery: ${snapshot.lastRecovery.recoveryMs} ms`
                : 'No active corridor hazards'}
            </div>
          </div>
        </div>

        {/* Module Launch Cards */}
        <div className="space-y-3">
          <h2 className="font-mono text-[11px] font-medium text-[var(--ink-secondary)]">
            Logistics Modules
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--ink-primary)] font-medium text-[14px]">
                  <RoutePathIcon className="h-4 w-4 text-[var(--accent-quantum)]" />
                  <span>01 Route Optimization</span>
                </div>
                <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
                  Compare classical nearest-neighbor dispatch against SQA quantum tunneling across {params.nodeScale} delivery stops.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveSection('routing')}
                className="w-full justify-between font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-recessed)] hover:bg-[var(--bg-canvas)] cursor-pointer"
              >
                <span>Open Route Field</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--ink-primary)] font-medium text-[14px]">
                  <WarehouseIcon className="h-4 w-4 text-[var(--accent-warehouse)]" />
                  <span>02 Hub &amp; Warehouse Lattice</span>
                </div>
                <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
                  Balance regional warehouse capacities, inspect catchment radii, and eliminate overloaded fulfillment facilities.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveSection('warehouse')}
                className="w-full justify-between font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-recessed)] hover:bg-[var(--bg-canvas)] cursor-pointer"
              >
                <span>Open Hub Lattice</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--ink-primary)] font-medium text-[14px]">
                  <DockDoorIcon className="h-4 w-4 text-[var(--accent-bifurcation)]" />
                  <span>03 Dock &amp; Wave Schedule</span>
                </div>
                <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
                  Resolve 24-hour dock gate conflicts and wave tardiness using Ballistic Simulated Bifurcation.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveSection('scheduling')}
                className="w-full justify-between font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-recessed)] hover:bg-[var(--bg-canvas)] cursor-pointer"
              >
                <span>Open Wave Schedule</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[var(--ink-primary)] font-medium text-[14px]">
                  <TruckIcon className="h-4 w-4 text-[var(--accent-ground)]" />
                  <span>Fleet &amp; Shipments</span>
                </div>
                <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
                  Inspect live vehicle assignments, warehouse capacities, and customer stop demands from the active scenario graph.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveSection('fleet')}
                className="w-full justify-between font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-recessed)] hover:bg-[var(--bg-canvas)] cursor-pointer"
              >
                <span>Inspect Fleet &amp; Shipments</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
