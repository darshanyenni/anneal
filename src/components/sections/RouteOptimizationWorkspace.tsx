import { useEffect, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Fuel, Globe, Network, X } from 'lucide-react';
import { BlueprintStage } from '@/components/canvas/BlueprintStage';
import { ComparisonModeSwitcher } from '@/components/custom/ComparisonModeSwitcher';
import { RouteLeafletMap } from '@/components/map/RouteLeafletMap';
import { SuddenDisruptionPanel } from '@/components/sections/SuddenDisruptionPanel';
import { TruckIcon } from '@/components/icons/LogisticsIcons';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { formatINR } from '@/utils/currency';
import { cn } from '@/lib/utils';

export function RouteOptimizationWorkspace() {
  const {
    routeViewMode,
    setRouteViewMode,
    selectedTruckId,
    hiddenTruckIds,
    toggleTruckVisibility,
    setAllTrucksVisible,
    fuelMode,
    setFuelMode,
    fuelPricePerL,
    setFuelPricePerL,
    fuelEfficiencyKmPerL,
    setFuelEfficiencyKmPerL,
    avgSpeedKmh,
    stopDwellMin,
    comparisonMode,
    openTruckDrawer,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );
  const [fuelEditOpen, setFuelEditOpen] = useState(false);
  const [disruptionSimOpen, setDisruptionSimOpen] = useState(false);

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  useEffect(() => {
    if (!fuelEditOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setFuelEditOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [fuelEditOpen]);

  const isClassicalFocused = comparisonMode === 'classical';
  const qSol =
    snapshot?.quantumSolution.kind === 'routing' ? snapshot.quantumSolution : null;
  const cSol =
    snapshot?.classicalSolution.kind === 'routing' ? snapshot.classicalSolution : null;
  const activeSol = isClassicalFocused ? cSol : qSol;
  const graph = snapshot?.graph;
  const nodes = graph?.nodes ?? [];

  const totalStops = Math.max(0, nodes.length - 1);
  const totalDemand = nodes.slice(1).reduce((sum, n) => sum + n.demand, 0);
  const routes = activeSol?.routes ?? [];
  const capPerTruck = activeSol?.vehicleCapacity ?? 120;
  const totalCapacity = routes.length * capPerTruck;
  const violations = activeSol?.capacityViolations ?? 0;
  const totalDistKm = activeSol?.totalDistanceKm ?? 0;
  const cFuelCost =
    ((cSol?.totalDistanceKm ?? totalDistKm) / Math.max(0.5, fuelEfficiencyKmPerL)) *
    fuelPricePerL;
  const qFuelCost =
    ((qSol?.totalDistanceKm ?? totalDistKm) / Math.max(0.5, fuelEfficiencyKmPerL)) *
    fuelPricePerL;
  const fuelSavingsInr = Math.max(0, cFuelCost - qFuelCost);

  // Transparently derived operational estimates
  const estDeliveryHours =
    totalDistKm / Math.max(1, avgSpeedKmh) + (totalStops * stopDwellMin) / 60;
  const estFuelCost =
    (totalDistKm / Math.max(0.5, fuelEfficiencyKmPerL)) * fuelPricePerL;

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-canvas)]">
      {/* Operational Metrics & View Mode Strip (outside canvas, zero overlap) */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 relative">
        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Toggle: Network Field vs Geographical Map */}
          <div
            role="group"
            aria-label="Route View Mode"
            className="inline-flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-0.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => setRouteViewMode('network')}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-[11px] font-medium transition-colors cursor-pointer',
                routeViewMode === 'network'
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-transparent'
              )}
            >
              <Network className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
              <span>Network Field</span>
            </button>
            <button
              type="button"
              onClick={() => setRouteViewMode('map')}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-[11px] font-medium transition-colors cursor-pointer',
                routeViewMode === 'map'
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-transparent'
              )}
            >
              <Globe className="h-3.5 w-3.5 text-[var(--accent-warehouse)]" />
              <span>Geographical Map</span>
            </button>
          </div>

          <ComparisonModeSwitcher />

          <button
            type="button"
            onClick={() => setDisruptionSimOpen((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 h-7 rounded-md border px-2.5 font-mono text-[10.5px] font-semibold cursor-pointer transition-colors',
              disruptionSimOpen
                ? 'border-[#FF8C1A] bg-[#FF8C1A]/20 text-[#FFB366]'
                : 'border-[#FF8C1A]/45 bg-[#FF8C1A]/10 text-[#FF8C1A] hover:bg-[#FF8C1A]/20'
            )}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Sudden Disruption</span>
          </button>
        </div>

        {/* Real Operational Metrics (Capacity, Distance, Est. Time, Est. Fuel) */}
        <div className="flex flex-wrap items-center gap-3 font-tabular text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--ink-muted)]">Cap / Load:</span>
            <span
              className={cn(
                'font-medium',
                violations > 0
                  ? 'text-[var(--accent-disruption)]'
                  : 'text-[var(--ink-primary)]'
              )}
            >
              {totalDemand}/{totalCapacity}u
            </span>
            {violations > 0 && (
              <span className="rounded bg-[var(--accent-disruption)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-disruption)]">
                {violations} over
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[var(--ink-muted)]">Dist:</span>
            <span className="font-medium text-[var(--ink-primary)]">
              {totalDistKm.toFixed(1)} km
            </span>
          </div>

          <div
            className="hidden sm:flex items-center gap-1.5"
            title={`Estimated at ${avgSpeedKmh} km/h avg speed + ${stopDwellMin} min/stop dwell`}
          >
            <span className="text-[var(--ink-muted)]">Est. Time:</span>
            <span className="font-medium text-[var(--ink-primary)]">
              {estDeliveryHours.toFixed(1)}h
            </span>
            <span className="text-[10px] text-[var(--ink-muted)]">
              (@{avgSpeedKmh}km/h)
            </span>
          </div>

          <div className="relative flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFuelEditOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 py-0.5 hover:border-[var(--accent-quantum)] cursor-pointer"
              title="Edit fuel price & efficiency assumptions"
            >
              <Fuel className="h-3 w-3 text-[var(--accent-warning)]" />
              <span className="text-[var(--ink-muted)]">Fuel:</span>
              <span className="font-medium text-[var(--ink-primary)]">
                {formatINR(estFuelCost)}
              </span>
              {comparisonMode === 'quantum' && fuelSavingsInr > 0 && (
                <span className="rounded bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#10B981]">
                  −{formatINR(fuelSavingsInr)}
                </span>
              )}
            </button>

            {fuelEditOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setFuelEditOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="dialog"
                  aria-label="INR Fuel Cost Estimator"
                  className="absolute right-0 top-full mt-1.5 z-50 w-72 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 shadow-xl space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)]">
                    <span className="font-mono text-[10.5px] font-semibold text-[var(--ink-primary)] truncate">
                      INR Fuel Cost Estimator
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="inline-flex rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-0.5 font-mono text-[10px]">
                        <button
                          type="button"
                          onClick={() => setFuelMode('diesel')}
                          className={cn(
                            'px-1.5 py-0.5 rounded cursor-pointer transition-colors',
                            fuelMode === 'diesel'
                              ? 'bg-[#2563EB] text-[#FFFFFF] font-medium'
                              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          )}
                        >
                          Diesel
                        </button>
                        <button
                          type="button"
                          onClick={() => setFuelMode('ev')}
                          className={cn(
                            'px-1.5 py-0.5 rounded cursor-pointer transition-colors',
                            fuelMode === 'ev'
                              ? 'bg-[#2563EB] text-[#FFFFFF] font-medium'
                              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          )}
                        >
                          EV
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFuelEditOpen(false)}
                        aria-label="Close Fuel Cost panel"
                        title="Close Fuel Cost panel (Esc)"
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)] hover:bg-[#1E293B] hover:border-[#334155] hover:text-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <label className="block space-y-1">
                    <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                      {fuelMode === 'diesel' ? 'Diesel Rate (₹ / L)' : 'EV Tariff (₹ / kWh)'}
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      max="500"
                      value={fuelPricePerL}
                      onChange={(e) => setFuelPricePerL(Number(e.target.value) || 104.11)}
                      className="w-full h-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 font-tabular text-[11px] text-[var(--ink-primary)] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                      {fuelMode === 'diesel' ? 'Efficiency (km / L)' : 'Efficiency (km / kWh)'}
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="40"
                      value={fuelEfficiencyKmPerL}
                      onChange={(e) =>
                        setFuelEfficiencyKmPerL(Number(e.target.value) || 6.5)
                      }
                      className="w-full h-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 font-tabular text-[11px] text-[var(--ink-primary)] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                    />
                  </label>
                  <div className="pt-1.5 border-t border-[var(--border-hairline)] font-tabular text-[10px] text-[var(--ink-secondary)]">
                    {(totalDistKm / Math.max(0.5, fuelEfficiencyKmPerL)).toFixed(1)}{' '}
                    {fuelMode === 'diesel' ? 'L' : 'kWh'} × ₹{fuelPricePerL.toFixed(2)} ={' '}
                    <span className="text-[var(--ink-primary)] font-semibold">
                      {formatINR(estFuelCost)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {disruptionSimOpen && (
        <SuddenDisruptionPanel
          snapshot={snapshot}
          onClose={() => setDisruptionSimOpen(false)}
        />
      )}

      {/* Fleet Route Legend & Filter Bar */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-recessed)]/50 px-3 py-1.5 flex items-center gap-2 overflow-x-auto select-none">
        <div className="inline-flex items-center gap-1.5 shrink-0 font-mono text-[10px] text-[var(--ink-secondary)] pr-1 border-r border-[var(--border-hairline)]">
          <TruckIcon className="h-3.5 w-3.5 text-[var(--accent-ground)]" />
          <span>Fleet ({routes.length})</span>
          <button
            type="button"
            onClick={() => setAllTrucksVisible(hiddenTruckIds.length > 0)}
            className="text-[var(--accent-quantum)] hover:underline cursor-pointer ml-1"
          >
            {hiddenTruckIds.length > 0 ? 'Show All' : 'Hide All'}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {routes.map((route, idx) => {
            const load = route.reduce((s, nid) => s + (nodes[nid]?.demand ?? 0), 0);
            const overloaded = load > capPerTruck;
            const selected = selectedTruckId === idx;
            const hidden = hiddenTruckIds.includes(idx);

            return (
              <div
                key={idx}
                className={cn(
                  'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-tabular text-[10px] shrink-0 transition-colors',
                  selected
                    ? 'border-[var(--accent-quantum)] bg-[var(--accent-quantum)]/12 text-[var(--ink-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                )}
              >
                <button
                  type="button"
                  onClick={() => openTruckDrawer(`T${idx + 1}`)}
                  className="inline-flex items-center gap-1 cursor-pointer"
                  title={`Inspect Truck T${idx + 1} (${route.length} stops)`}
                >
                  <span className="font-semibold text-[var(--ink-primary)]">
                    T{idx + 1}
                  </span>
                  <span
                    className={
                      overloaded
                        ? 'text-[var(--accent-disruption)] font-semibold'
                        : 'text-[var(--ink-muted)]'
                    }
                  >
                    {load}/{capPerTruck}u
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleTruckVisibility(idx)}
                  aria-label={`Toggle Truck ${idx + 1} Visibility`}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer ml-0.5"
                >
                  {hidden ? (
                    <EyeOff className="h-3 w-3" />
                  ) : (
                    <Eye className="h-3 w-3 text-[var(--accent-quantum)]" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Unobstructed Route Stage */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {routeViewMode === 'network' ? <BlueprintStage /> : <RouteLeafletMap />}
      </div>
    </div>
  );
}
