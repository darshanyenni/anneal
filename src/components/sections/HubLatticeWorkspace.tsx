import { useEffect, useState } from 'react';
import { Box, Power, PowerOff, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { BlueprintStage } from '@/components/canvas/BlueprintStage';
import { ComparisonModeSwitcher } from '@/components/custom/ComparisonModeSwitcher';
import { DisruptionIcon, WarehouseIcon } from '@/components/icons/LogisticsIcons';
import { Warehouse3DStage } from '@/components/sections/Warehouse3DStage';
import { isHubDisabled, nodeDemandWithChaos } from '@/engine/scenarios';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

export function HubLatticeWorkspace() {
  const {
    selectedHubId,
    setSelectedHubId,
    hubZoom,
    setHubZoom,
    resetHubView,
    toggleHubOutage,
    comparisonMode,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );
  const [view3D, setView3D] = useState(true);

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const graph = snapshot?.graph;
  const hubs = graph?.candidateHubs ?? [];
  const nodes = graph?.nodes ?? [];
  const isClassical = comparisonMode === 'classical';
  const qHubSol =
    snapshot?.quantumSolution.kind === 'warehouse' ? snapshot.quantumSolution : null;
  const cHubSol =
    snapshot?.classicalSolution.kind === 'warehouse' ? snapshot.classicalSolution : null;
  const sol = isClassical ? cHubSol : qHubSol;
  const peakReductionPct =
    cHubSol && qHubSol && cHubSol.maxHubLoadPct > 0
      ? Math.max(0, cHubSol.maxHubLoadPct - qHubSol.maxHubLoadPct)
      : 0;

  const totalDemand = nodes
    .slice(1)
    .reduce((sum, nd) => sum + nodeDemandWithChaos(nd, graph?.disruptions ?? []), 0);

  const activeHubsList = hubs.filter((h) => !isHubDisabled(h, graph?.disruptions ?? []));
  const offlineHubsList = hubs.filter((h) => isHubDisabled(h, graph?.disruptions ?? []));
  const totalActiveCap = activeHubsList.reduce((sum, h) => sum + h.capacity, 0);
  const capacityShortfall = Math.max(0, totalDemand - totalActiveCap);
  const isInfeasible = hubs.length > 0 && capacityShortfall > 0;

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-canvas)]">
      {/* Top Operational Sub-Bar (outside canvas, zero overlap) */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 font-tabular text-[11px]">
          <div className="flex items-center gap-1.5">
            <WarehouseIcon className="h-3.5 w-3.5 text-[var(--accent-warehouse)]" />
            <span className="text-[var(--ink-muted)]">Active Hubs:</span>
            <span className="font-medium text-[var(--ink-primary)]">
              {sol?.activeHubIds.length ?? 0}/{activeHubsList.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[var(--ink-muted)]">Demand / Active Cap:</span>
            <span
              className={cn(
                'font-medium',
                isInfeasible ? 'text-[var(--accent-disruption)]' : 'text-[var(--ink-primary)]'
              )}
            >
              {totalDemand}/{totalActiveCap}u
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[var(--ink-muted)]">Peak Load:</span>
            <span
              className={cn(
                'font-medium',
                (sol?.maxHubLoadPct ?? 0) > 95
                  ? 'text-[var(--accent-disruption)]'
                  : 'text-[var(--ink-primary)]'
              )}
            >
              {sol ? `${sol.maxHubLoadPct.toFixed(1)}%` : '—'}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            <span className="text-[var(--ink-muted)]">SLA:</span>
            <span className="font-medium text-[var(--accent-ground)]">
              {sol ? `${sol.slaCoveragePct.toFixed(1)}%` : '—'}
            </span>
          </div>
        </div>

        {/* Strict Feasibility / Outage Recovery Status + Comparison Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setView3D((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 h-7 rounded-md border px-2.5 font-mono text-[10.5px] font-semibold cursor-pointer transition-colors',
              view3D
                ? 'border-[#00D8FF] bg-[#00D8FF]/15 text-[#00D8FF]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)]'
            )}
          >
            <Box className="h-3.5 w-3.5" />
            <span>{view3D ? '3D Isometric' : '2D Blueprint'}</span>
          </button>

          <ComparisonModeSwitcher />

          {comparisonMode === 'quantum' && peakReductionPct > 0.2 && (
            <span className="rounded bg-[#10B981]/15 px-2 py-0.5 font-tabular text-[10px] font-semibold text-[#10B981]">
              −{peakReductionPct.toFixed(1)}% Peak Load
            </span>
          )}

          {isInfeasible && (
            <div
              role="alert"
              className="inline-flex items-center gap-1.5 rounded border border-[var(--accent-disruption)] bg-[var(--accent-disruption)]/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-disruption)]"
            >
              <DisruptionIcon className="h-3.5 w-3.5" />
              <span>Infeasible — Capacity Shortfall (-{capacityShortfall}u)</span>
            </div>
          )}

          {!isInfeasible && offlineHubsList.length > 0 && snapshot?.lastRecovery && (
            <div className="inline-flex items-center gap-1.5 rounded border border-[var(--accent-warning)]/60 bg-[var(--accent-warning)]/12 px-2.5 py-0.5 font-tabular text-[11px] font-medium text-[var(--accent-warning)]">
              <span>
                {offlineHubsList.length} Hub Offline · Reassigned in{' '}
                {snapshot.lastRecovery.recoveryMs}ms
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Hub Selector & Outage Simulation Strip */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-recessed)]/50 px-3 py-1.5 flex items-center gap-2 overflow-x-auto select-none">
        <span className="font-mono text-[10px] text-[var(--ink-secondary)] shrink-0 pr-1 border-r border-[var(--border-hairline)]">
          Hubs ({hubs.length})
        </span>
        <div className="flex items-center gap-1.5">
          {hubs.slice(0, 16).map((hub) => {
            const offline = isHubDisabled(hub, graph?.disruptions ?? []);
            const active = sol?.activeHubIds.includes(hub.id) ?? false;
            const load = sol?.hubLoads[hub.id] ?? 0;
            const cap = Math.max(1, sol?.hubCapacities[hub.id] ?? hub.capacity);
            const pct = Math.round((load / cap) * 100);
            const selected = selectedHubId === hub.id;

            if (!active && !offline) return null;

            return (
              <div
                key={hub.id}
                className={cn(
                  'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-tabular text-[10px] shrink-0 transition-colors',
                  offline
                    ? 'border-[var(--accent-disruption)]/70 bg-[var(--accent-disruption)]/10 text-[var(--accent-disruption)]'
                    : selected
                      ? 'border-[var(--accent-quantum)] bg-[var(--accent-quantum)]/12 text-[var(--ink-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                )}
              >
                <button
                  type="button"
                  onClick={() => setSelectedHubId(hub.id)}
                  className="inline-flex items-center gap-1 cursor-pointer"
                >
                  <span className="font-semibold">
                    H{String(hub.id + 1).padStart(2, '0')}
                  </span>
                  <span>{offline ? 'OFFLINE' : `${pct}%`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleHubOutage(hub.id, hub.x, hub.y, hub.label)}
                  title={offline ? 'Restore Hub Online' : 'Simulate Hub Outage'}
                  aria-label={
                    offline ? `Restore ${hub.label}` : `Toggle Outage for ${hub.label}`
                  }
                  className="ml-0.5 text-[var(--ink-muted)] hover:text-[var(--accent-disruption)] cursor-pointer"
                >
                  {offline ? (
                    <Power className="h-3 w-3 text-[var(--accent-ground)]" />
                  ) : (
                    <PowerOff className="h-3 w-3" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Unobstructed Hub Lattice Canvas (3D Isometric or 2D Blueprint) */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {view3D ? <Warehouse3DStage snapshot={snapshot} /> : <BlueprintStage />}

        {/* Zoom In / Out / Reset Controls */}
        <div
          aria-label="Hub Lattice Zoom Controls"
          className="absolute bottom-3 left-3 z-30 inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 p-1 shadow-sm backdrop-blur-sm select-none"
        >
          <button
            type="button"
            onClick={() => setHubZoom(hubZoom - 0.2)}
            disabled={hubZoom <= 0.6}
            aria-label="Zoom Out"
            title="Zoom Out"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] disabled:opacity-40 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[42px] text-center font-tabular text-[11px] font-medium text-[var(--ink-primary)]">
            {Math.round(hubZoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setHubZoom(hubZoom + 0.2)}
            disabled={hubZoom >= 2.5}
            aria-label="Zoom In"
            title="Zoom In"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] disabled:opacity-40 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <div className="h-4 w-px bg-[var(--border-hairline)] mx-0.5" />
          <button
            type="button"
            onClick={resetHubView}
            aria-label="Reset View"
            title="Reset View (100%)"
            className="inline-flex h-7 items-center gap-1 rounded px-1.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}
