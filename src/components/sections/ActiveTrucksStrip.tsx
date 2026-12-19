import { memo, useEffect, useState } from 'react';
import { ArrowRight, Radio } from 'lucide-react';
import {
  Truck3DVisual,
  getTruckStatusPalette,
} from '@/components/icons/Truck3DVisual';
import { annealWorkerClient } from '@/engine/workerClient';
import { peekSharedFleetProgress, useSimulationStore } from '@/store/useSimulationStore';
import type { TruckLiveStatus, WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

export const ActiveTrucksStrip = memo(function ActiveTrucksStrip() {
  const {
    fleet,
    truckLocations,
    fleetPlaying,
    simulateLiveMovement,
    status,
    openTruckDrawer,
    setActiveSection,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const graph = snapshot?.graph;
  const nodes = graph?.nodes ?? [];
  const qSol =
    snapshot?.quantumSolution.kind === 'routing'
      ? snapshot.quantumSolution
      : snapshot?.classicalSolution.kind === 'routing'
        ? snapshot.classicalSolution
        : null;
  const routes = qSol?.routes ?? [];
  const sharedProgress = peekSharedFleetProgress();
  const isRunning = fleetPlaying || simulateLiveMovement || status === 'annealing';

  const visibleTrucks = fleet.slice(0, 4);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-primary)]">
            Active Trucks (Click Any Card for 3D Telemetry)
          </h3>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#00D8FF]/35 bg-[#00D8FF]/10 px-2 py-0.5 font-mono text-[9.5px] text-[#00D8FF]">
            <Radio className="h-2.5 w-2.5" />
            Simulated GPS
          </span>
        </div>

        <button
          type="button"
          onClick={() => setActiveSection('routing')}
          className="inline-flex items-center gap-1 font-mono text-[11px] text-[#00D8FF] hover:underline cursor-pointer"
        >
          <span>View Full Route Map</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {visibleTrucks.map((veh, idx) => {
          const truckKey = `T${idx + 1}`;
          const loc = truckLocations[truckKey];
          const route = routes[idx] ?? [];
          const cap = veh.maxCapacity || qSol?.vehicleCapacity || 158;
          const load = route.reduce((sum, nid) => sum + (nodes[nid]?.demand ?? 0), 0);
          const hasCustom =
            loc &&
            (simulateLiveMovement ||
              loc.status !== 'At Depot' ||
              Math.abs(loc.lat - 17.7041) > 0.006);
          const liveStatus: TruckLiveStatus = hasCustom
            ? loc.status
            : isRunning && route.length > 0
              ? 'En Route'
              : veh.status === 'maintenance'
                ? 'Loading'
                : 'At Depot';
          const palette = getTruckStatusPalette(liveStatus);
          const progressPct =
            loc && hasCustom
              ? Math.round(loc.progress * 100)
              : route.length > 0 && (isRunning || sharedProgress > 0)
                ? Math.round((((sharedProgress + idx * 0.13) % 1 + 1) % 1) * 100)
                : 0;

          return (
            <button
              key={veh.id}
              type="button"
              onClick={() => openTruckDrawer(truckKey)}
              className="nexus-glass-card-3d rounded-xl p-3.5 text-left flex flex-col justify-between gap-2.5 cursor-pointer border"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-display text-[14px] font-bold text-[var(--ink-primary)]">
                    {truckKey} · {veh.id}
                  </div>
                  <div className="font-mono text-[10px] text-[var(--ink-muted)] truncate">
                    {veh.type} · {route.length} stops
                  </div>
                </div>
                <span
                  className={cn(
                    'rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold shrink-0',
                    palette.pillClass
                  )}
                >
                  {palette.label}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <Truck3DVisual status={liveStatus} className="w-20 h-12 shrink-0" />
                <div className="text-right font-tabular space-y-0.5 min-w-0">
                  <div className="text-[12px] font-semibold text-[var(--ink-primary)]">
                    {load}/{cap}u
                  </div>
                  <div className="font-mono text-[9.5px] text-[#00D8FF] truncate max-w-[115px]">
                    {loc?.locationLabel ?? 'VIZAG-AP CORE'}
                  </div>
                  <div className="font-mono text-[9.5px] text-[#00E58F]">
                    {progressPct}% complete
                  </div>
                </div>
              </div>

              <div className="h-1.5 w-full rounded-full bg-[#04081A]/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#1E6BFF] to-[#00E58F]"
                  style={{ width: `${Math.max(6, progressPct)}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
});
