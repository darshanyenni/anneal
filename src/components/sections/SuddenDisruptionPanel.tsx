import { memo, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Construction,
  Gauge,
  Route,
  Truck,
  X,
} from 'lucide-react';
import {
  computeDeltaAlternativeRoutes,
  type RouteAlternativeOption,
  type SuddenDisruptionKind,
} from '@/engine/deltaReroute';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { formatINR } from '@/utils/currency';
import { cn } from '@/lib/utils';

interface SuddenDisruptionPanelProps {
  snapshot: WorkerSnapshot | null;
  onClose: () => void;
}

const DISRUPTION_TYPES: Array<{
  kind: SuddenDisruptionKind;
  label: string;
  icon: typeof CloudRain;
}> = [
  { kind: 'cyclone', label: 'Heavy Rain / Cyclone Alert', icon: CloudRain },
  { kind: 'roadblock', label: 'Road Block (Corridor Closed)', icon: Construction },
  { kind: 'traffic', label: 'Traffic Surge', icon: Gauge },
  { kind: 'breakdown', label: 'Truck Breakdown', icon: Truck },
];

export const SuddenDisruptionPanel = memo(function SuddenDisruptionPanel({
  snapshot,
  onClose,
}: SuddenDisruptionPanelProps) {
  const {
    selectedTruckId,
    avgSpeedKmh,
    fuelPricePerL,
    fuelEfficiencyKmPerL,
    updateTruckLocation,
    addIncident,
  } = useSimulationStore();

  const [activeKind, setActiveKind] = useState<SuddenDisruptionKind>('cyclone');
  const [appliedId, setAppliedId] = useState<string | null>(null);

  const rerouteResult = useMemo(() => {
    if (!snapshot || snapshot.quantumSolution.kind !== 'routing') return null;
    return computeDeltaAlternativeRoutes({
      graph: snapshot.graph,
      solution: snapshot.quantumSolution,
      kind: activeKind,
      targetTruckIndex: selectedTruckId,
      avgSpeedKmh,
      fuelPricePerL,
      fuelEfficiencyKmPerL,
    });
  }, [
    snapshot,
    activeKind,
    selectedTruckId,
    avgSpeedKmh,
    fuelPricePerL,
    fuelEfficiencyKmPerL,
  ]);

  const handleApplyOption = (opt: RouteAlternativeOption) => {
    annealWorkerClient.applyRouteOverride(opt.routes, opt.totalDistanceKm);
    updateTruckLocation(opt.impactedTruckKey, {
      status: opt.id === 'primary' ? 'Delayed' : 'En Route',
      locationLabel: `${opt.title} Active`,
    });
    if (opt.neighborTruckKey) {
      updateTruckLocation(opt.neighborTruckKey, {
        status: 'En Route',
        locationLabel: `Assisting ${opt.impactedTruckKey}`,
      });
    }
    const kindLabel =
      DISRUPTION_TYPES.find((d) => d.kind === activeKind)?.label ?? activeKind;
    addIncident({
      truckId: opt.impactedTruckKey,
      category:
        activeKind === 'breakdown'
          ? 'Breakdown'
          : activeKind === 'roadblock'
            ? 'Road Closure'
            : 'Traffic Delay',
      severity: opt.riskLevel === 'High' ? 'High' : 'Medium',
      description: `Applied ${opt.title} for ${kindLabel} (${opt.distanceDeltaKm >= 0 ? '+' : ''}${opt.distanceDeltaKm} km)`,
    });
    setAppliedId(opt.id);
  };

  return (
    <div className="shrink-0 border-b border-[#00D8FF]/35 bg-[#07102E]/95 backdrop-blur-md px-3.5 py-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-[#FF8C1A]" />
          <span className="font-display text-[13px] font-bold text-[var(--ink-primary)]">
            Sudden Disruption Simulator
          </span>
          <span className="rounded-full border border-[#FF8C1A]/45 bg-[#FF8C1A]/15 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#FFB366]">
            Simulated Disruption
          </span>
          {rerouteResult && (
            <span className="rounded-full border border-[#00D8FF]/40 bg-[#00D8FF]/12 px-2 py-0.5 font-tabular text-[9.5px] font-semibold text-[#00D8FF]">
              Delta Solve: {rerouteResult.computeMs} ms
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Sudden Disruption Simulator"
          className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 4 Sudden Trouble Triggers */}
      <div className="flex flex-wrap items-center gap-1.5">
        {DISRUPTION_TYPES.map((item) => {
          const Icon = item.icon;
          const active = activeKind === item.kind;
          return (
            <button
              key={item.kind}
              type="button"
              onClick={() => {
                setActiveKind(item.kind);
                setAppliedId(null);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 h-7 rounded-lg border px-2.5 font-mono text-[10.5px] font-medium cursor-pointer transition-colors',
                active
                  ? 'border-[#FF8C1A] bg-[#FF8C1A]/20 text-[#FFB366]'
                  : 'border-[var(--border-hairline)] bg-[#0B1434] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3 Clickable Alternative Route Options Side-by-Side */}
      {rerouteResult && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {rerouteResult.options.map((opt) => {
            const isApplied = appliedId === opt.id;
            const riskClass =
              opt.riskLevel === 'Low'
                ? 'border-[#00E58F]/45 bg-[#00E58F]/15 text-[#00E58F]'
                : opt.riskLevel === 'Medium'
                  ? 'border-[#FF8C1A]/45 bg-[#FF8C1A]/15 text-[#FF8C1A]'
                  : 'border-[#EF4444]/45 bg-[#EF4444]/15 text-[#F87171]';

            return (
              <div
                key={opt.id}
                className={cn(
                  'rounded-xl border p-2.5 flex flex-col justify-between gap-2 transition-colors',
                  isApplied
                    ? 'border-[#00E58F] bg-[#00E58F]/10'
                    : 'border-[var(--border-hairline)] bg-[#0B1434]/85 hover:border-[#00D8FF]/55'
                )}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-display text-[12px] font-bold text-[var(--ink-primary)]">
                      <Route className="h-3.5 w-3.5 text-[#00D8FF]" />
                      {opt.title}
                    </span>
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold',
                        riskClass
                      )}
                    >
                      {opt.riskLevel} Risk
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-[var(--ink-secondary)]">
                    {opt.subtitle}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-hairline)]/60 font-tabular text-[10.5px]">
                  <div className="space-x-2">
                    <span className="text-[var(--ink-primary)] font-semibold">
                      {opt.distanceDeltaKm >= 0 ? '+' : ''}
                      {opt.distanceDeltaKm} km
                    </span>
                    <span className="text-[var(--ink-muted)]">·</span>
                    <span className="text-[#00D8FF] font-semibold">
                      {opt.etaDeltaMin >= 0 ? '+' : ''}
                      {opt.etaDeltaMin} min
                    </span>
                    <span className="text-[var(--ink-muted)]">·</span>
                    <span className="text-[var(--ink-secondary)]">
                      {opt.fuelDeltaInr >= 0 ? '+' : '-'}
                      {formatINR(Math.abs(opt.fuelDeltaInr))}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApplyOption(opt)}
                    className={cn(
                      'inline-flex items-center gap-1 h-7 rounded-lg px-2.5 font-mono text-[10px] font-semibold cursor-pointer transition-colors',
                      isApplied
                        ? 'bg-[#00E58F] text-[#04081A]'
                        : 'bg-[#1E6BFF] hover:bg-[#1557D6] text-white'
                    )}
                  >
                    {isApplied ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Applied</span>
                      </>
                    ) : (
                      <span>Apply Route</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
