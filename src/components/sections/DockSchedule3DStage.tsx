import { memo, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { GanttBlock, WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

interface DockSchedule3DStageProps {
  snapshot: WorkerSnapshot | null;
}

function slotToTime(slot: number): string {
  const totalMins = Math.max(0, Math.min(24 * 60, Math.round((slot / 48) * 24 * 60)));
  const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const DockSchedule3DStage = memo(function DockSchedule3DStage({
  snapshot,
}: DockSchedule3DStageProps) {
  const { comparisonMode, telemetry } = useSimulationStore();
  const [selectedBlock, setSelectedBlock] = useState<GanttBlock | null>(null);

  const isClassical = comparisonMode === 'classical';
  const sol = isClassical
    ? snapshot?.classicalSolution.kind === 'scheduling'
      ? snapshot.classicalSolution
      : null
    : snapshot?.quantumSolution.kind === 'scheduling'
      ? snapshot.quantumSolution
      : null;

  const dockCount = Math.min(8, Math.max(6, snapshot?.graph.docks.length ?? 8));
  const blocks = sol?.blocks ?? [];

  const blocksByDock = useMemo(() => {
    const map: GanttBlock[][] = Array.from({ length: dockCount }, () => []);
    for (const blk of blocks) {
      const idx = blk.dockId % dockCount;
      map[idx].push(blk);
    }
    return map;
  }, [blocks, dockCount]);

  const conflictCount = blocks.filter((b) => b.hasConflict).length;

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-gradient-to-b from-[#04081A] via-[#07102E] to-[#04081A] p-4 select-none">
      {/* Top 3D Beveled Header & Auto-Resolve Clashes */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
          <span className="rounded-full border border-[#38BDF8]/35 bg-[#0B1434] px-2.5 py-1 font-semibold text-[#00D8FF]">
            3D DOCK BAY LANES (DOCK-01–DOCK-{String(dockCount).padStart(2, '0')})
          </span>
          {conflictCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EF4444]/60 bg-[#EF4444]/20 px-2.5 py-1 font-semibold text-[#F87171] animate-pulse">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{conflictCount} Overlapping Clash Block(s)</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00E58F]/50 bg-[#00E58F]/15 px-2.5 py-1 font-semibold text-[#00E58F]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>All Dock Bays Conflict-Free</span>
            </span>
          )}
          <span className="font-tabular text-[var(--ink-muted)]">
            Solve:{' '}
            {telemetry.convergenceMs !== null
              ? `${Math.round(telemetry.convergenceMs)} ms`
              : '— ms'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => annealWorkerClient.autoResolveDocks()}
          className="inline-flex items-center gap-1.5 h-8 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] px-3 font-mono text-[11px] font-semibold text-white shadow-[0_6px_18px_rgba(30,107,255,0.4)] cursor-pointer transition-all hover:-translate-y-0.5"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Auto-Resolve Clashes</span>
        </button>
      </div>

      {/* 3D Perspective Container */}
      <div
        className="flex-1 min-h-0 overflow-y-auto pr-1"
        style={{ perspective: '950px' }}
      >
        <div
          className="space-y-2.5 pb-4"
          style={{
            transform: 'rotateX(6deg)',
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Time Ruler */}
          <div className="flex items-center pl-[92px] pr-2 font-mono text-[9.5px] text-[var(--ink-muted)] justify-between">
            {['00:00', '04:00', '08:00', '12:00', '16:00', '20:00', '24:00'].map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>

          {blocksByDock.map((laneBlocks, dockIdx) => {
            const laneClash = laneBlocks.some((b) => b.hasConflict);
            return (
              <div
                key={dockIdx}
                className={cn(
                  'relative flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-all',
                  'shadow-[0_10px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)]',
                  laneClash
                    ? 'border-[#EF4444]/60 bg-[#0B1434]/90'
                    : 'border-[#38BDF8]/20 bg-[#0B1434]/80'
                )}
              >
                {/* Beveled Dock Label */}
                <div className="w-[82px] shrink-0 font-mono text-[10.5px] font-bold text-[var(--ink-primary)] flex items-center justify-between">
                  <span>DOCK-{String(dockIdx + 1).padStart(2, '0')}</span>
                  {laneClash && (
                    <span className="h-2 w-2 rounded-full bg-[#EF4444] animate-ping" />
                  )}
                </div>

                {/* 48-Slot Beveled Lane Track */}
                <div className="relative flex-1 h-9 rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/85 overflow-hidden">
                  {laneBlocks.map((blk) => {
                    const leftPct = Math.max(0, Math.min(96, (blk.startSlot / 48) * 100));
                    const widthPct = Math.max(
                      4.5,
                      Math.min(100 - leftPct, ((blk.endSlot - blk.startSlot) / 48) * 100)
                    );
                    const isSelected =
                      selectedBlock?.shipmentId === blk.shipmentId &&
                      selectedBlock?.dockId === blk.dockId;

                    return (
                      <button
                        key={`${blk.dockId}-${blk.shipmentId}-${blk.startSlot}`}
                        type="button"
                        onClick={() => setSelectedBlock(blk)}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                        }}
                        title={`Wave #${blk.shipmentId} · ${slotToTime(blk.startSlot)}–${slotToTime(blk.endSlot)}`}
                        className={cn(
                          'absolute top-1 bottom-1 rounded-md border px-1.5 flex items-center justify-between font-mono text-[9.5px] font-bold cursor-pointer transition-all hover:-translate-y-0.5',
                          blk.hasConflict
                            ? 'border-[#F87171] bg-gradient-to-b from-[#EF4444]/85 to-[#991B1B]/90 text-white shadow-[0_0_16px_rgba(239,68,68,0.75)] animate-pulse'
                            : blk.isTardy
                              ? 'border-[#FDBA74]/70 bg-gradient-to-b from-[#FF8C1A]/85 to-[#9A3412]/90 text-white shadow-[0_4px_12px_rgba(255,140,26,0.35)]'
                              : 'border-[#60A5FA]/70 bg-gradient-to-b from-[#1E6BFF]/85 to-[#0B2C7A]/95 text-white shadow-[0_4px_12px_rgba(30,107,255,0.35)]',
                          isSelected && 'ring-2 ring-[#00D8FF]'
                        )}
                      >
                        <span className="truncate">S{blk.shipmentId}</span>
                        {blk.hasConflict && (
                          <span className="hidden sm:inline text-[8px] uppercase">CLASH</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Block Inspector Footer */}
      {selectedBlock && (
        <div className="shrink-0 mt-2 rounded-xl border border-[#00D8FF]/40 bg-[#07102E]/95 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-[#00D8FF]">
              Shipment S{selectedBlock.shipmentId}
            </span>
            <span className="text-[var(--ink-primary)]">
              DOCK-{String((selectedBlock.dockId % dockCount) + 1).padStart(2, '0')}
            </span>
            <span className="text-[var(--ink-secondary)]">
              {slotToTime(selectedBlock.startSlot)} – {slotToTime(selectedBlock.endSlot)}
            </span>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[9.5px] font-semibold',
                selectedBlock.hasConflict
                  ? 'bg-[#EF4444]/20 text-[#F87171]'
                  : 'bg-[#00E58F]/15 text-[#00E58F]'
              )}
            >
              {selectedBlock.hasConflict ? 'Overlapping Clash' : 'Slot Clear'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedBlock(null)}
            className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
});
