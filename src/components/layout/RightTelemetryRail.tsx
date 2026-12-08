import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Activity, ShieldAlert, Sigma, X } from 'lucide-react';
import { TabularCounter } from '@/components/custom/TabularCounter';
import { ConvergenceChart } from '@/components/telemetry/ConvergenceChart';
import { Separator } from '@/components/ui/separator';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { OptimizationDomain, WorkerSnapshot } from '@/types/simulation';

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
      { key: 'distanceKm', label: 'Total Distance (km)', unit: ' km', decimals: 1 },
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
      { key: 'makespanHours', label: 'Makespan (hrs)', unit: ' h', decimals: 1 },
      { key: 'dockConflicts', label: 'Dock Conflicts', unit: '', decimals: 0 },
      { key: 'onTimeRatePct', label: 'On-Time Wave Rate', unit: '%', decimals: 1 },
      { key: 'dockUtilizationPct', label: 'Dock Utilization', unit: '%', decimals: 1 },
    ],
    hamiltonian: 'H = H_make + λ₁H_dock + λ₂H_prec',
    hamiltonianNote: 'Multi-echelon wave & dock contention penalty',
  },
};

export function RightTelemetryRail() {
  const {
    domain,
    telemetry,
    params,
    disruptions,
    rightRailOpen,
    setRightRailOpen,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  useEffect(() => {
    return annealWorkerClient.subscribe((snap) => setSnapshot(snap));
  }, []);

  if (!rightRailOpen) return null;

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
    <aside className="w-[272px] 2xl:w-[300px] shrink-0 border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-col overflow-y-auto select-none z-20 max-[1279px]:fixed max-[1279px]:top-[52px] max-[1279px]:bottom-[112px] max-[1279px]:right-0 max-[1279px]:shadow-lg">
      {/* Rail Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1.5">
          <Activity className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
          <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[var(--ink-secondary)] uppercase">
            Telemetry Inspector
          </span>
        </div>
        <button
          type="button"
          onClick={() => setRightRailOpen(false)}
          className="xl:hidden text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          aria-label="Close Telemetry Rail"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Live Delta Hero Card */}
      <div className="p-3 border-b border-[var(--border-hairline)] shrink-0">
        <div className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--ink-secondary)] uppercase">
              Energy Reduction
            </span>
            <span className="font-tabular text-[10px] text-[var(--ink-muted)]">
              ITER {String(telemetry.iteration).padStart(3, '0')}/{telemetry.maxIterations}
            </span>
          </div>

          <div className="text-[28px] font-semibold leading-none tracking-[-0.02em] text-[var(--accent-ground)]">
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
      </div>

      {/* Shock Recovery Resilience Strip */}
      <AnimatePresence>
        {disruptions.length > 0 && lastRecovery && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="border-b border-[var(--border-hairline)] overflow-hidden shrink-0"
          >
            <div className="p-3 bg-[#FF3B00]/6 space-y-2">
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
          </motion.div>
        )}
      </AnimatePresence>

      {/* Domain-Specific Metrics Grid + Convergence Chart */}
      <div className="p-3 space-y-2 border-b border-[var(--border-hairline)] shrink-0">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[var(--ink-secondary)] uppercase">
            Domain Readout
          </span>
          <span className="font-mono text-[9px] text-[var(--ink-muted)]">
            CL → Q
          </span>
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          {domainCfg.rows.map((row) => {
            const cVal = classicalMetrics[row.key] ?? null;
            const qVal = quantumMetrics[row.key] ?? null;
            return (
              <div
                key={row.key}
                className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 flex items-center justify-between gap-2"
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

        <ConvergenceChart
          history={snapshot?.oscilloscope.history ?? []}
          chaosEvents={snapshot?.chaosEvents ?? []}
          status={snapshot?.status ?? 'idle'}
        />
      </div>

      {/* Ising Hamiltonian Formula Card */}
      <div className="p-3 space-y-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <Sigma className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
          <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[var(--ink-secondary)] uppercase">
            Ising Hamiltonian
          </span>
        </div>

        <div className="rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-3 space-y-1.5">
          <div className="font-tabular text-[12px] font-semibold text-[var(--ink-primary)] tracking-[-0.01em]">
            {domainCfg.hamiltonian}
          </div>
          <div className="font-mono text-[10px] text-[var(--ink-secondary)] leading-relaxed">
            {domainCfg.hamiltonianNote}
          </div>
          <Separator className="bg-[var(--border-hairline)] my-1.5" />
          <div className="flex items-center justify-between font-tabular text-[10px] text-[var(--ink-muted)]">
            <span>Γ = {params.gamma.toFixed(2)}</span>
            <span>T = {params.temperature.toFixed(2)}</span>
            <span>M = {params.trotterSlices}</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
