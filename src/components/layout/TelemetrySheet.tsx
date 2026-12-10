import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, ChevronDown, ShieldAlert, Sigma, X } from 'lucide-react';
import { TabularCounter } from '@/components/custom/TabularCounter';
import { ConvergenceChart } from '@/components/telemetry/ConvergenceChart';
import { Separator } from '@/components/ui/separator';
import { annealWorkerClient } from '@/engine/workerClient';
import { ANNEAL_SPRING, useSimulationStore } from '@/store/useSimulationStore';
import type { OptimizationDomain, WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

interface MetricRowConfig {
  key: string;
  label: string;
  unit: string;
  decimals: number;
}

const DOMAIN_METRICS_CONFIG: Record<
  OptimizationDomain,
  {
    rows: MetricRowConfig[];
    hamiltonian: string;
    hamiltonianNote: string;
  }
> = {
  routing: {
    rows: [
      { key: 'distanceKm', label: 'Total Distance', unit: ' km', decimals: 1 },
      { key: 'fleetUtilizationPct', label: 'Fleet Utilization', unit: '%', decimals: 1 },
      { key: 'routeCrossings', label: 'Route Crossings', unit: '', decimals: 0 },
      { key: 'capacityViolations', label: 'Capacity Violations', unit: '', decimals: 0 },
    ],
    hamiltonian: 'H = H_dist + λ₁H_cap + λ₂H_tw',
    hamiltonianNote: 'CVRP capacity & time-window Ising penalty',
  },
  warehouse: {
    rows: [
      { key: 'avgFulfillmentRadiusKm', label: 'Avg Fulfillment Radius', unit: ' km', decimals: 1 },
      { key: 'loadVariance', label: 'Hub Load Variance', unit: ' σ²', decimals: 1 },
      { key: 'maxHubLoadPct', label: 'Peak Hub Load', unit: '%', decimals: 1 },
      { key: 'slaCoveragePct', label: 'SLA Coverage', unit: '%', decimals: 1 },
    ],
    hamiltonian: 'H = H_loc + λ₁H_cap + λ₂H_dist',
    hamiltonianNote: 'Capacitated facility p-median QUBO objective',
  },
  scheduling: {
    rows: [
      { key: 'makespanHours', label: 'Makespan', unit: ' h', decimals: 1 },
      { key: 'dockConflicts', label: 'Dock Conflicts', unit: '', decimals: 0 },
      { key: 'onTimeRatePct', label: 'On-Time Wave Rate', unit: '%', decimals: 1 },
      { key: 'dockUtilizationPct', label: 'Dock Utilization', unit: '%', decimals: 1 },
    ],
    hamiltonian: 'H = H_make + λ₁H_dock + λ₂H_prec',
    hamiltonianNote: 'Multi-echelon wave & dock contention penalty',
  },
};

export function TelemetrySheet() {
  const {
    activeOverlay,
    closeOverlays,
    domain,
    telemetry,
    params,
    disruptions,
  } = useSimulationStore();

  const [hamiltonianOpen, setHamiltonianOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  useEffect(() => {
    return annealWorkerClient.subscribe((snap) => setSnapshot(snap));
  }, []);

  const isOpen = activeOverlay === 'telemetry';
  const domainCfg = DOMAIN_METRICS_CONFIG[domain];
  const classicalMetrics = snapshot?.metrics.classical ?? {};
  const quantumMetrics = snapshot?.metrics.quantum ?? {};
  const lastRecovery = snapshot?.lastRecovery ?? null;
  const containmentPct =
    snapshot && snapshot.classicalEnergy > 0
      ? Math.max(
          0,
          ((snapshot.classicalEnergy - snapshot.quantumEnergy) /
            snapshot.classicalEnergy) *
            100
        )
      : 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Click-outside dismiss backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={closeOverlays}
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]"
          />

          {/* Responsive Glass Sheet: 340px right slide-over on md+, 65vh bottom sheet on mobile */}
          <motion.aside
            initial={{ opacity: 0, x: 28, y: 20 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, x: 28, y: 20 }}
            transition={ANNEAL_SPRING}
            aria-label="Telemetry Inspector Sheet"
            className={cn(
              'fixed z-50 border border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden select-none',
              // Mobile: bottom sheet 65vh
              'inset-x-0 bottom-0 h-[65vh] rounded-t-2xl',
              // Desktop >= 768px: 340px floating right-side glass sheet
              'md:inset-x-auto md:top-[64px] md:right-4 md:bottom-20 md:h-auto md:w-[340px] md:rounded-xl'
            )}
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[var(--accent-ground)]" />
                <span className="font-mono text-[11px] font-semibold tracking-[0.06em] text-[var(--ink-primary)] uppercase">
                  Telemetry Inspector
                </span>
              </div>
              <button
                type="button"
                onClick={closeOverlays}
                aria-label="Close Telemetry Inspector"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {/* Classical vs Quantum Hero Comparison Card */}
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/80 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--ink-secondary)] uppercase">
                    Energy Reduction
                  </span>
                  <span className="font-tabular text-[10px] text-[var(--ink-muted)]">
                    ITER {String(telemetry.iteration).padStart(3, '0')}/{telemetry.maxIterations}
                  </span>
                </div>

                <div className="text-[30px] font-semibold leading-none tracking-[-0.02em] text-[var(--accent-ground)]">
                  <TabularCounter
                    value={telemetry.energyReductionPct}
                    decimals={1}
                    suffix="%"
                    placeholder="—"
                  />
                </div>

                <Separator className="bg-[var(--border-hairline)]" />

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <div className="font-mono text-[9px] text-[var(--ink-muted)] uppercase">
                      Classical vs Quantum
                    </div>
                    <div className="font-tabular font-medium text-[var(--ink-primary)] mt-0.5">
                      {telemetry.classicalCost !== null && telemetry.quantumCost !== null
                        ? `${telemetry.classicalCost.toFixed(0)} → ${telemetry.quantumCost.toFixed(0)}`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[9px] text-[var(--ink-muted)] uppercase">
                      Elapsed Time
                    </div>
                    <div className="font-tabular font-medium text-[var(--ink-primary)] mt-0.5">
                      <TabularCounter
                        value={telemetry.convergenceMs}
                        decimals={0}
                        suffix=" ms"
                        placeholder="—"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Shock Recovery Resilience Strip */}
              {disruptions.length > 0 && lastRecovery && (
                <div className="rounded-lg border border-[var(--accent-classical)]/40 bg-[var(--accent-classical)]/8 p-3 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 text-[var(--accent-classical)]" />
                    <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--accent-classical)] uppercase">
                      Shock Recovery
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1">
                      <div className="font-mono text-[8px] text-[var(--ink-muted)] uppercase">
                        Recovery
                      </div>
                      <div className="font-tabular text-[11px] font-semibold text-[var(--ink-primary)]">
                        {lastRecovery.recoveryMs > 0 ? `${lastRecovery.recoveryMs}ms` : '...'}
                      </div>
                    </div>
                    <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1">
                      <div className="font-mono text-[8px] text-[var(--ink-muted)] uppercase">
                        CL Spike
                      </div>
                      <div className="font-tabular text-[11px] font-semibold text-[var(--accent-classical)]">
                        +{lastRecovery.classicalSpikePct.toFixed(1)}%
                      </div>
                    </div>
                    <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1">
                      <div className="font-mono text-[8px] text-[var(--ink-muted)] uppercase">
                        Containment
                      </div>
                      <div className="font-tabular text-[11px] font-semibold text-[var(--accent-ground)]">
                        {containmentPct.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Live Convergence Chart */}
              <ConvergenceChart
                history={snapshot?.oscilloscope.history ?? []}
                chaosEvents={snapshot?.chaosEvents ?? []}
                status={snapshot?.status ?? 'idle'}
              />

              {/* Domain KPI Grid */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--ink-secondary)] uppercase">
                    Domain KPIs
                  </span>
                  <span className="font-mono text-[9px] text-[var(--ink-muted)]">
                    CL → Q
                  </span>
                </div>
                {domainCfg.rows.map((row) => {
                  const cVal = classicalMetrics[row.key] ?? null;
                  const qVal = quantumMetrics[row.key] ?? null;
                  return (
                    <div
                      key={row.key}
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <span className="font-mono text-[10px] text-[var(--ink-secondary)] truncate">
                        {row.label}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0 font-tabular text-[11px]">
                        <span className="text-[var(--accent-classical)]">
                          {cVal !== null ? cVal.toFixed(row.decimals) : '—'}
                        </span>
                        <span className="text-[var(--ink-muted)]">→</span>
                        <span className="font-semibold text-[var(--ink-primary)]">
                          <TabularCounter
                            value={qVal}
                            decimals={row.decimals}
                            suffix={row.unit}
                            placeholder="—"
                          />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Collapsible Ising Hamiltonian Equation Accordion */}
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setHamiltonianOpen((o) => !o)}
                  className="w-full px-3 py-2 flex items-center justify-between font-mono text-[10px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sigma className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
                    <span>ISING HAMILTONIAN EQUATION</span>
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 transition-transform duration-200',
                      hamiltonianOpen && 'rotate-180'
                    )}
                  />
                </button>
                {hamiltonianOpen && (
                  <div className="px-3 pb-3 pt-1 border-t border-[var(--border-hairline)] space-y-1.5">
                    <div className="font-tabular text-[12px] font-semibold text-[var(--ink-primary)]">
                      {domainCfg.hamiltonian}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--ink-secondary)]">
                      {domainCfg.hamiltonianNote}
                    </div>
                    <div className="flex items-center justify-between font-tabular text-[10px] text-[var(--ink-muted)] pt-1">
                      <span>Γ = {params.gamma.toFixed(2)}</span>
                      <span>T = {params.temperature.toFixed(2)}</span>
                      <span>M = {params.trotterSlices}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
