import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Plus, Search } from 'lucide-react';
import { ParcelIcon } from '@/components/icons/LogisticsIcons';
import { Button } from '@/components/ui/button';
import { annealWorkerClient } from '@/engine/workerClient';
import { peekSharedFleetProgress, useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

type DeliveryFilter = 'all' | 'delayed' | 'in_transit' | 'delivered';

export function EmployeeDeliveriesView() {
  const {
    truckLocations,
    fleetPlaying,
    simulateLiveMovement,
    status,
    avgSpeedKmh,
    openTruckDrawer,
    setActiveSection,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );
  const [filter, setFilter] = useState<DeliveryFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const graph = snapshot?.graph;
  const nodes = graph?.nodes ?? [];
  const depotLabel = nodes[0]?.label ?? 'VIZAG-AP CORE';
  const qSol =
    snapshot?.quantumSolution.kind === 'routing'
      ? snapshot.quantumSolution
      : snapshot?.classicalSolution.kind === 'routing'
        ? snapshot.classicalSolution
        : null;

  const sharedProgress = peekSharedFleetProgress();
  const isMoving = fleetPlaying || simulateLiveMovement || status === 'annealing';

  const allDeliveries = useMemo(() => {
    const assignmentMap = new Map<
      number,
      { truckKey: string; stopSeq: number; totalStops: number }
    >();
    if (qSol) {
      qSol.routes.forEach((route, rIdx) => {
        route.forEach((nid, sIdx) => {
          assignmentMap.set(nid, {
            truckKey: `T${rIdx + 1}`,
            stopSeq: sIdx + 1,
            totalStops: route.length,
          });
        });
      });
    }

    return nodes.slice(1).map((nd) => {
      const orderId = `KG-${String(nd.id).padStart(3, '0')}`;
      const assign = assignmentMap.get(nd.id);
      const truckKey = assign?.truckKey ?? 'T1';
      const loc = truckLocations[truckKey];
      const truckIdx = Math.max(0, Number(truckKey.replace('T', '')) - 1);
      const progress =
        loc && (simulateLiveMovement || loc.status !== 'At Depot')
          ? loc.progress
          : isMoving || sharedProgress > 0
            ? ((sharedProgress + truckIdx * 0.13) % 1 + 1) % 1
            : 0;
      const currentStopIdx =
        loc && (simulateLiveMovement || loc.status !== 'At Depot')
          ? loc.currentStopIndex
          : assign
            ? Math.floor(progress * assign.totalStops)
            : 0;

      let deliveryState: Exclude<DeliveryFilter, 'all'> = 'in_transit';
      let stateLabel = 'In Transit';
      if (loc?.status === 'Delayed') {
        deliveryState = 'delayed';
        stateLabel = 'Delayed';
      } else if (assign && assign.stopSeq - 1 < currentStopIdx) {
        deliveryState = 'delivered';
        stateLabel = 'Delivered';
      } else if (status === 'converged' && nd.id % 5 === 0) {
        // Show realistic completed drops for converged wave milestones
        deliveryState = 'delivered';
        stateLabel = 'Delivered';
      }

      const distKm = Math.hypot(nd.x - (nodes[0]?.x ?? 0.5), nd.y - (nodes[0]?.y ?? 0.5)) * 140;
      const etaMin = Math.max(
        8,
        Math.round((distKm / Math.max(1, avgSpeedKmh)) * 60 + (assign?.stopSeq ?? 1) * 6)
      );
      const etaText =
        deliveryState === 'delivered'
          ? 'Completed'
          : etaMin >= 60
            ? `${(etaMin / 60).toFixed(1)}h`
            : `${etaMin}m`;

      return {
        nodeId: nd.id,
        orderId,
        routeHub: `${depotLabel} → ${nd.label}`,
        truckKey,
        units: nd.demand,
        deliveryState,
        stateLabel,
        etaText,
        stopSeq: assign?.stopSeq ?? 1,
      };
    });
  }, [
    nodes,
    qSol,
    truckLocations,
    simulateLiveMovement,
    isMoving,
    sharedProgress,
    status,
    depotLabel,
    avgSpeedKmh,
  ]);

  const counts = useMemo(() => {
    let delayed = 0;
    let in_transit = 0;
    let delivered = 0;
    for (const d of allDeliveries) {
      if (d.deliveryState === 'delayed') delayed++;
      else if (d.deliveryState === 'delivered') delivered++;
      else in_transit++;
    }
    return { all: allDeliveries.length, delayed, in_transit, delivered };
  }, [allDeliveries]);

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allDeliveries.filter((r) => {
      if (filter !== 'all' && r.deliveryState !== filter) return false;
      if (q) {
        return (
          r.orderId.toLowerCase().includes(q) ||
          r.routeHub.toLowerCase().includes(q) ||
          r.truckKey.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allDeliveries, filter, query]);

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden p-3.5 md:p-4 gap-3">
      {/* Compact Top Filter & Search Strip */}
      <div className="nexus-glass-panel shrink-0 rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 pr-2 border-r border-[var(--border-hairline)]">
            <ParcelIcon className="h-4 w-4 text-[#00D8FF]" />
            <span className="font-display text-[14px] font-bold text-[var(--ink-primary)]">
              Deliveries &amp; Shipments
            </span>
            <span className="font-tabular text-[11px] text-[#00D8FF]">
              ({visibleRows.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'delayed', label: `Delayed (${counts.delayed})` },
                { id: 'in_transit', label: `In Transit (${counts.in_transit})` },
                { id: 'delivered', label: `Delivered (${counts.delivered})` },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={cn(
                  'rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors cursor-pointer',
                  filter === pill.id
                    ? 'border-[#00D8FF]/60 bg-[#1E6BFF]/25 text-white'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)]/70 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-48 sm:w-56">
            <Search className="h-3.5 w-3.5 text-[#00D8FF] absolute left-2.5 top-2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter KG-001, hub, T1..."
              className="w-full h-7.5 rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/75 pl-8 pr-2.5 font-mono text-[11px] text-[var(--ink-primary)] focus:outline-none focus:ring-1 focus:ring-[#00D8FF]"
            />
          </div>
          <Button
            type="button"
            onClick={() => setActiveSection('shipments')}
            className="h-7.5 gap-1 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] text-white font-mono text-[10.5px] font-semibold px-2.5 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>CRUD</span>
          </Button>
        </div>
      </div>

      {/* High-Density Scannable Table (48px rows -> 7+ rows visible without scrolling) */}
      <div className="nexus-glass-panel flex-1 min-h-0 rounded-xl border overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-[#0B1434] border-b border-[var(--border-hairline)] font-mono text-[10px] uppercase tracking-[0.04em] text-[#00D8FF]">
            <tr>
              <th className="py-2 px-3">Order ID</th>
              <th className="py-2 px-3">Route / Hub</th>
              <th className="py-2 px-3">Truck</th>
              <th className="py-2 px-3">Units</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3">ETA</th>
              <th className="py-2 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)] font-mono text-[11.5px]">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[var(--ink-muted)]">
                  No deliveries match the selected filter.
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => (
                <tr
                  key={row.nodeId}
                  onClick={() => openTruckDrawer(row.truckKey)}
                  className="h-[46px] hover:bg-[#1E6BFF]/14 transition-colors cursor-pointer"
                >
                  <td className="py-1.5 px-3 font-tabular font-bold text-[#00D8FF] whitespace-nowrap">
                    {row.orderId}
                  </td>
                  <td className="py-1.5 px-3 text-[var(--ink-primary)] truncate max-w-[260px]">
                    {row.routeHub}
                  </td>
                  <td className="py-1.5 px-3 font-tabular font-semibold text-white whitespace-nowrap">
                    <span className="rounded border border-[#1E6BFF]/45 bg-[#1E6BFF]/15 px-1.5 py-0.5 text-[10px]">
                      {row.truckKey} · #{row.stopSeq}
                    </span>
                  </td>
                  <td className="py-1.5 px-3 font-tabular text-[var(--ink-secondary)] whitespace-nowrap">
                    {row.units}u
                  </td>
                  <td className="py-1.5 px-3 whitespace-nowrap">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-semibold',
                        row.deliveryState === 'delayed'
                          ? 'border-[#FF8C1A]/45 bg-[#FF8C1A]/15 text-[#FF8C1A]'
                          : row.deliveryState === 'delivered'
                            ? 'border-[#00E58F]/45 bg-[#00E58F]/15 text-[#00E58F]'
                            : 'border-[#00D8FF]/45 bg-[#00D8FF]/12 text-[#00D8FF]'
                      )}
                    >
                      {row.stateLabel}
                    </span>
                  </td>
                  <td className="py-1.5 px-3 font-tabular text-[var(--ink-secondary)] whitespace-nowrap">
                    {row.etaText}
                  </td>
                  <td className="py-1.5 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openTruckDrawer(row.truckKey);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#00D8FF]/40 bg-[#04081A]/75 px-2 py-1 text-[10px] font-semibold text-[#00D8FF] hover:bg-[#1E6BFF]/25 cursor-pointer"
                    >
                      <span>Details</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
