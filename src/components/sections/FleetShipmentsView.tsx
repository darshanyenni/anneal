import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  CustomerPinIcon,
  ParcelIcon,
  TruckIcon,
  WarehouseIcon,
} from '@/components/icons/LogisticsIcons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';

export function FleetShipmentsView() {
  const { scenario, params, setActiveSection } = useSimulationStore();
  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const graph = snapshot?.graph;
  const qSol = snapshot?.quantumSolution;
  const routes = qSol?.kind === 'routing' ? qSol.routes : [];
  const hubs = graph?.candidateHubs ?? [];
  const stops = graph?.nodes.slice(1, 31) ?? [];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--bg-canvas)] p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
                Fleet &amp; Shipments
              </h1>
              <Badge
                variant="outline"
                className="rounded border-[var(--border-hairline)] bg-[var(--bg-recessed)] font-mono text-[10px] text-[var(--ink-secondary)]"
              >
                Read-only · CRUD in Phase 10
              </Badge>
            </div>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Live operational roster for {scenario.name} · {params.nodeScale} stops · {params.assetCount} units
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => setActiveSection('routing')}
            className="gap-2 font-mono text-[11px] border-[var(--border-hairline)] bg-[var(--bg-surface)] cursor-pointer shrink-0"
          >
            <span>Open Route Optimization</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Active Fleet Routes */}
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                <TruckIcon className="h-4 w-4 text-[var(--accent-ground)]" />
                <span>Fleet Vehicles ({routes.length})</span>
              </div>
            </div>
            <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
              {routes.length === 0 ? (
                <div className="text-[12px] text-[var(--ink-muted)] py-4 text-center">
                  Switch to 01 Route Optimization to compute vehicle routes.
                </div>
              ) : (
                routes.map((route, idx) => {
                  const load = route.reduce(
                    (sum, nid) => sum + (graph?.nodes[nid]?.demand ?? 0),
                    0
                  );
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/60 px-2.5 py-2 font-tabular text-[11px]"
                    >
                      <span className="font-medium text-[var(--ink-primary)]">
                        TRUCK-{String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[var(--ink-secondary)]">
                        {route.length} stops · {load}u
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Warehouse Hubs */}
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                <WarehouseIcon className="h-4 w-4 text-[var(--accent-warehouse)]" />
                <span>Warehouses ({hubs.length})</span>
              </div>
            </div>
            <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
              {hubs.slice(0, 16).map((hub) => {
                const isActive =
                  qSol?.kind === 'warehouse' && qSol.activeHubIds.includes(hub.id);
                const load =
                  qSol?.kind === 'warehouse' ? (qSol.hubLoads[hub.id] ?? 0) : 0;
                return (
                  <div
                    key={hub.id}
                    className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/60 px-2.5 py-2 font-tabular text-[11px]"
                  >
                    <span className="font-medium text-[var(--ink-primary)]">
                      {hub.label}
                    </span>
                    <span
                      className={
                        isActive
                          ? 'text-[var(--accent-warehouse)] font-medium'
                          : 'text-[var(--ink-muted)]'
                      }
                    >
                      {isActive ? `${load}/${hub.capacity}u` : `Cap ${hub.capacity}u`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Customer Shipments */}
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                <ParcelIcon className="h-4 w-4 text-[var(--accent-quantum)]" />
                <span>Customer Stops (Sample 30)</span>
              </div>
            </div>
            <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
              {stops.map((nd) => (
                <div
                  key={nd.id}
                  className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/60 px-2.5 py-2 font-tabular text-[11px]"
                >
                  <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)] font-medium">
                    <CustomerPinIcon className="h-3 w-3 text-[var(--ink-muted)]" />
                    <span>{nd.label}</span>
                  </span>
                  <span className="text-[var(--ink-secondary)]">
                    {nd.demand}u · P{nd.priority}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
