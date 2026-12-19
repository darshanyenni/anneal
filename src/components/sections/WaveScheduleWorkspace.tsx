import { useEffect, useState } from 'react';
import { Box, ChevronDown, ChevronUp } from 'lucide-react';
import { BlueprintStage } from '@/components/canvas/BlueprintStage';
import { ComparisonModeSwitcher } from '@/components/custom/ComparisonModeSwitcher';
import { DisruptionIcon, DockDoorIcon } from '@/components/icons/LogisticsIcons';
import { DockSchedule3DStage } from '@/components/sections/DockSchedule3DStage';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

export function WaveScheduleWorkspace() {
  const { showBifurcationStrip, setShowBifurcationStrip, comparisonMode } =
    useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );
  const [view3D, setView3D] = useState(true);

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const isClassical = comparisonMode === 'classical';
  const qSchedSol =
    snapshot?.quantumSolution.kind === 'scheduling' ? snapshot.quantumSolution : null;
  const cSchedSol =
    snapshot?.classicalSolution.kind === 'scheduling' ? snapshot.classicalSolution : null;
  const sol = isClassical ? cSchedSol : qSchedSol;

  const conflicts = sol?.dockConflicts ?? 0;
  const conflictDelta =
    cSchedSol && qSchedSol ? Math.max(0, cSchedSol.dockConflicts - qSchedSol.dockConflicts) : 0;

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-canvas)]">
      {/* Top Operational Sub-Bar (outside canvas, zero overlap) */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 font-tabular text-[11px]">
          <div className="flex items-center gap-1.5">
            <DockDoorIcon className="h-3.5 w-3.5 text-[var(--accent-bifurcation)]" />
            <span className="text-[var(--ink-muted)]">Makespan:</span>
            <span className="font-medium text-[var(--ink-primary)]">
              {sol ? `${sol.makespanHours.toFixed(1)}h` : '—'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[var(--ink-muted)]">Dock Conflicts:</span>
            <span
              className={cn(
                'inline-flex items-center gap-1 font-medium',
                conflicts > 0
                  ? 'text-[var(--accent-disruption)]'
                  : 'text-[var(--accent-ground)]'
              )}
            >
              {conflicts > 0 && <DisruptionIcon className="h-3 w-3" />}
              <span>{conflicts}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[var(--ink-muted)]">On-Time Rate:</span>
            <span className="font-medium text-[var(--ink-primary)]">
              {sol ? `${sol.onTimeRatePct.toFixed(1)}%` : '—'}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5">
            <span className="text-[var(--ink-muted)]">Dock Util:</span>
            <span className="font-medium text-[var(--ink-primary)]">
              {sol ? `${sol.dockUtilizationPct.toFixed(1)}%` : '—'}
            </span>
          </div>
        </div>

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
            <span>{view3D ? '3D Dock Lanes' : '2D Blueprint'}</span>
          </button>

          <ComparisonModeSwitcher />

          {comparisonMode === 'quantum' && conflictDelta > 0 && (
            <span className="rounded bg-[#10B981]/15 px-2 py-0.5 font-tabular text-[10px] font-semibold text-[#10B981]">
              −{conflictDelta} Conflicts Resolved
            </span>
          )}

          <button
            type="button"
            onClick={() => setShowBifurcationStrip(!showBifurcationStrip)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent-bifurcation)] cursor-pointer"
          >
            <span>Phase Space</span>
            {showBifurcationStrip ? (
              <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            )}
          </button>
        </div>
      </div>

      {/* Main Unobstructed Dock Gantt & Collapsible Bifurcation Canvas */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {view3D ? <DockSchedule3DStage snapshot={snapshot} /> : <BlueprintStage />}
      </div>
    </div>
  );
}
