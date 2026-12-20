import { memo } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Wrench,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type DockFlowType = 'inbound' | 'outbound';

export interface EnrichedDockSlot {
  key: string;
  dockId: number;
  dockCode: string;
  shipmentId: number;
  truckId: string;
  flowType: DockFlowType;
  cargoUnits: number;
  hubCode: string;
  hubName: string;
  startSlot: number; // 0..48 (mapped onto 06:00-22:00 shift view)
  endSlot: number;
  startLabel: string;
  endLabel: string;
  durationMin: number;
  isTardy: boolean;
  hasConflict: boolean;
  conflictReason?: string;
  priority: number;
}

export interface DockLaneInfo {
  dockId: number;
  dockCode: string;
  status: 'operational' | 'congested' | 'maintenance';
  hubCode: string;
  blocks: EnrichedDockSlot[];
}

export function slotToShiftTime(slot: number): string {
  // Map 0..48 across the active 06:00 - 22:00 (16h = 960 min) shift window
  const clamped = Math.max(0, Math.min(48, slot));
  const totalMins = 6 * 60 + Math.round((clamped / 48) * 16 * 60);
  const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

interface DockSchedule3DStageProps {
  lanes: DockLaneInfo[];
  mode: '3d-bay' | 'compact-table';
  selectedKey: string | null;
  onSelectSlot: (slot: EnrichedDockSlot) => void;
}

const SHIFT_TICKS = ['06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'];

export const DockSchedule3DStage = memo(function DockSchedule3DStage({
  lanes,
  mode,
  selectedKey,
  onSelectSlot,
}: DockSchedule3DStageProps) {
  if (mode === 'compact-table') {
    const allSlots = lanes
      .flatMap((l) => l.blocks)
      .sort((a, b) => a.startSlot - b.startSlot || a.dockId - b.dockId);

    return (
      <div className="flex-1 min-h-0 overflow-auto bg-[#060D1C] p-3">
        <div className="rounded-xl border border-slate-400/16 bg-[#0B1528]/90 overflow-x-auto">
          <table className="w-full text-left border-collapse font-mono text-[10.5px] whitespace-nowrap">
            <thead className="bg-[#060D1C] text-slate-400 text-[9.5px] uppercase tracking-[0.04em] border-b border-slate-400/16">
              <tr>
                <th className="px-2.5 py-2">Dock</th>
                <th className="px-2.5 py-2">Truck</th>
                <th className="px-2.5 py-2">Ship</th>
                <th className="px-2.5 py-2">Type</th>
                <th className="px-2.5 py-2">Hub</th>
                <th className="px-2.5 py-2">Window</th>
                <th className="px-2.5 py-2">Cargo</th>
                <th className="px-2.5 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-400/10">
              {allSlots.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    No scheduled dock assignments match the active filter.
                  </td>
                </tr>
              ) : (
                allSlots.map((slot) => {
                  const isSel = slot.key === selectedKey;
                  return (
                    <tr
                      key={slot.key}
                      onClick={() => onSelectSlot(slot)}
                      className={cn(
                        'cursor-pointer transition-colors',
                        isSel
                          ? 'bg-sky-500/15'
                          : 'hover:bg-slate-800/50'
                      )}
                    >
                      <td className="px-2.5 py-1.5 font-bold text-slate-100">
                        {slot.dockCode}
                      </td>
                      <td className="px-2.5 py-1.5 text-[#38BDF8] font-semibold">
                        {slot.truckId}
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-300">
                        S-{String(slot.shipmentId).padStart(2, '0')}
                      </td>
                      <td className="px-2.5 py-1.5">
                        <span
                          className={cn(
                            'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-semibold',
                            slot.flowType === 'inbound'
                              ? 'bg-sky-500/15 text-[#38BDF8]'
                              : 'bg-emerald-500/15 text-[#34D399]'
                          )}
                        >
                          {slot.flowType === 'inbound' ? (
                            <ArrowDownLeft className="h-2.5 w-2.5" />
                          ) : (
                            <ArrowUpRight className="h-2.5 w-2.5" />
                          )}
                          {slot.flowType === 'inbound' ? 'IN' : 'OUT'}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-300">{slot.hubCode}</td>
                      <td className="px-2.5 py-1.5 tabular-nums text-slate-200">
                        {slot.startLabel}–{slot.endLabel}
                      </td>
                      <td className="px-2.5 py-1.5 tabular-nums text-slate-200">
                        {slot.cargoUnits}u
                      </td>
                      <td className="px-2.5 py-1.5">
                        {slot.hasConflict ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#EF4444]/50 bg-[#EF4444]/15 px-2 py-0.5 text-[9.5px] font-semibold text-[#F87171]">
                            <AlertTriangle className="h-3 w-3" />
                            Clash
                          </span>
                        ) : slot.isTardy ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/50 bg-[#F59E0B]/15 px-2 py-0.5 text-[9.5px] font-semibold text-[#FBBF24]">
                            <Clock className="h-3 w-3" />
                            Tight
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-[#10B981]/45 bg-[#10B981]/12 px-2 py-0.5 text-[9.5px] font-semibold text-[#34D399]">
                            Confirmed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#060D1C] p-3 sm:p-4 select-none">
      {/* Subtle Semantic Legend */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[9.5px] text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-[#10B981]" />
            Confirmed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-[#F59E0B]" />
            Tight Buffer
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-[#EF4444]" />
            Overlapping Clash
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-[#64748B]" />
            Maintenance / Idle
          </span>
        </div>
        <span className="text-slate-500">
          Shift Window: 06:00–22:00 · Click any block to inspect
        </span>
      </div>

      {/* Scrollable Architectural Bay Timeline */}
      <div className="flex-1 min-h-0 overflow-auto pr-1">
        <div className="min-w-[540px] space-y-1.5 pb-2" style={{ perspective: '1000px' }}>
          {/* High-Contrast Time Ruler (06:00 - 22:00) */}
          <div className="flex items-center pl-[110px] pr-2 font-mono text-[9.5px] font-medium text-slate-400 justify-between">
            {SHIFT_TICKS.map((t) => (
              <span key={t} className="tabular-nums">
                {t}
              </span>
            ))}
          </div>

          {lanes.map((lane) => {
            const beaconColor =
              lane.status === 'congested'
                ? 'bg-[#EF4444]'
                : lane.status === 'maintenance'
                  ? 'bg-[#64748B]'
                  : 'bg-[#10B981]';

            return (
              <div
                key={lane.dockId}
                className={cn(
                  'relative flex items-stretch gap-2 rounded-xl border p-1.5 transition-colors',
                  'shadow-[0_6px_18px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.05)]',
                  lane.status === 'congested'
                    ? 'border-[#EF4444]/40 bg-[#0B1528]/95'
                    : lane.status === 'maintenance'
                      ? 'border-slate-600/40 bg-[#0A1120]/80 opacity-75'
                      : 'border-slate-400/16 bg-[#0B1528]/88'
                )}
              >
                {/* Lightweight CSS 3D Architectural Bay Gate (Left) */}
                <div
                  className="w-[98px] shrink-0 rounded-lg border border-slate-500/35 bg-gradient-to-br from-[#132038] to-[#081224] px-2 py-1.5 flex flex-col justify-between shadow-[inset_2px_2px_6px_rgba(255,255,255,0.06),inset_-2px_-2px_8px_rgba(0,0,0,0.5)]"
                  style={{ transform: 'rotateY(6deg)' }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[11px] font-bold text-slate-100">
                      {lane.dockCode}
                    </span>
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full shrink-0',
                        beaconColor,
                        lane.status === 'congested' && 'animate-pulse'
                      )}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono text-[9px] text-slate-400 mt-0.5">
                    <span>{lane.hubCode}</span>
                    {lane.status === 'maintenance' && (
                      <span className="inline-flex items-center gap-0.5 text-slate-400">
                        <Wrench className="h-2.5 w-2.5" />
                        Maint
                      </span>
                    )}
                  </div>
                </div>

                {/* Horizontal Timeline Lane Track */}
                <div className="relative flex-1 min-h-[42px] rounded-lg border border-slate-400/14 bg-[#060D1C]/90 overflow-hidden">
                  {/* Subtle Vertical Hour Gridlines */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, rgba(148,163,184,0.09) 1px, transparent 1px)',
                      backgroundSize: '12.5% 100%',
                    }}
                  />

                  {lane.status === 'maintenance' && lane.blocks.length === 0 ? (
                    <div className="absolute inset-0 flex items-center justify-center font-mono text-[10px] text-slate-500">
                      Bay offline — scheduled maintenance
                    </div>
                  ) : (
                    lane.blocks.map((slot) => {
                      const leftPct = Math.max(0, Math.min(97, (slot.startSlot / 48) * 100));
                      const rawWidthPct = ((slot.endSlot - slot.startSlot) / 48) * 100;
                      const widthPct = Math.max(
                        2.6,
                        Math.min(100 - leftPct, rawWidthPct)
                      );
                      const showBadgeText = widthPct >= 7.5;
                      const isSel = slot.key === selectedKey;

                      return (
                        <button
                          key={slot.key}
                          type="button"
                          onClick={() => onSelectSlot(slot)}
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                          }}
                          title={`${slot.truckId} · ${slot.flowType.toUpperCase()} · ${slot.cargoUnits}u · ${slot.startLabel}–${slot.endLabel}`}
                          className={cn(
                            'absolute top-1 bottom-1 rounded-md border px-1 flex flex-col justify-center text-left cursor-pointer transition-all hover:z-20 hover:-translate-y-0.5 overflow-hidden',
                            'shadow-[0_4px_10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]',
                            slot.hasConflict
                              ? 'border-[#EF4444] bg-[#2D1419]/95 text-red-100 animate-pulse z-10'
                              : slot.isTardy
                                ? 'border-[#F59E0B]/80 bg-[#2C1F0E]/95 text-amber-100'
                                : 'border-[#10B981]/65 bg-[#0C2621]/95 text-emerald-50',
                            isSel && 'ring-2 ring-[#38BDF8] z-30'
                          )}
                        >
                          {showBadgeText ? (
                            <>
                              <div className="flex items-center justify-between gap-0.5 font-mono text-[9.5px] font-bold leading-none">
                                <span className="truncate">{slot.truckId}</span>
                                <span
                                  className={cn(
                                    'shrink-0 text-[8px] uppercase px-1 py-0.5 rounded',
                                    slot.flowType === 'inbound'
                                      ? 'bg-sky-500/20 text-[#38BDF8]'
                                      : 'bg-emerald-500/20 text-[#34D399]'
                                  )}
                                >
                                  {slot.flowType === 'inbound' ? 'IN' : 'OUT'}
                                </span>
                              </div>
                              <div className="mt-0.5 flex items-center justify-between gap-0.5 font-mono text-[8.5px] text-slate-300 leading-none">
                                <span className="tabular-nums truncate">{slot.cargoUnits}u</span>
                                {slot.hasConflict && (
                                  <AlertTriangle className="h-2.5 w-2.5 text-[#EF4444] shrink-0" />
                                )}
                              </div>
                            </>
                          ) : (
                            <div className="font-mono text-[8px] font-bold text-center truncate leading-none">
                              {slot.truckId}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
