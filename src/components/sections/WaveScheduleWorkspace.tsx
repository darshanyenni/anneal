import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Box,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  PanelLeft,
  PanelRight,
  Search,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import { BlueprintStage } from '@/components/canvas/BlueprintStage';
import { ComparisonModeSwitcher } from '@/components/custom/ComparisonModeSwitcher';
import { buildEnterpriseHubNetwork } from '@/components/hub3d/hubNetworkData';
import {
  DockSchedule3DStage,
  slotToShiftTime,
  type DockLaneInfo,
  type EnrichedDockSlot,
} from '@/components/sections/DockSchedule3DStage';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

type DockFilter = 'all' | 'inbound' | 'outbound' | 'conflicts' | 'maintenance';
type DockViewMode = '3d-bay' | 'compact-table' | 'blueprint';

interface SlotOverride {
  dockId: number;
  startSlot: number;
  endSlot: number;
}

export function WaveScheduleWorkspace() {
  const { showBifurcationStrip, setShowBifurcationStrip, comparisonMode } =
    useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );
  const [viewMode, setViewMode] = useState<DockViewMode>('3d-bay');
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<DockFilter>('all');
  const [hubFilter, setHubFilter] = useState<string>('all');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [slotOverrides, setSlotOverrides] = useState<Record<string, SlotOverride>>({});
  const [leftOpenMobile, setLeftOpenMobile] = useState(false);
  const [rightOpenMobile, setRightOpenMobile] = useState(false);

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  // Reset manual slot overrides when scenario epoch changes
  useEffect(() => {
    setSlotOverrides({});
  }, [snapshot?.epoch]);

  const isClassical = comparisonMode === 'classical';
  const qSchedSol =
    snapshot?.quantumSolution.kind === 'scheduling' ? snapshot.quantumSolution : null;
  const cSchedSol =
    snapshot?.classicalSolution.kind === 'scheduling' ? snapshot.classicalSolution : null;
  const sol = isClassical ? cSchedSol : qSchedSol;

  // Sync Hub IDs with the Hub Lattice enterprise network
  const hubRecords = useMemo(() => {
    const whSol =
      snapshot?.quantumSolution.kind === 'warehouse' ? snapshot.quantumSolution : null;
    return buildEnterpriseHubNetwork({
      graph: snapshot?.graph,
      solution: whSol,
      densityDemo: false,
    }).hubs;
  }, [snapshot?.graph, snapshot?.quantumSolution]);

  const dockCount = Math.min(8, Math.max(6, snapshot?.graph.docks.length ?? 8));
  const rawBlocks = sol?.blocks ?? [];

  // Build enriched dock lanes & recompute live overlaps whenever slotOverrides change
  const { allLanes, allSlots, conflictCount, avgTurnaroundMin } = useMemo(() => {
    const dockHubs = Array.from({ length: dockCount }, (_, idx) => {
      const h = hubRecords[idx % Math.max(1, hubRecords.length)];
      return {
        hubCode: h?.code ?? `HUB-AP-${String(idx + 1).padStart(2, '0')}`,
        hubName: h?.name ?? `Regional Hub ${idx + 1}`,
      };
    });

    const enriched: EnrichedDockSlot[] = rawBlocks.map((blk, idx) => {
      const baseKey = `s-${blk.shipmentId}`;
      const ov = slotOverrides[baseKey];
      const dockId = (ov ? ov.dockId : blk.dockId) % dockCount;
      const startSlot = ov ? ov.startSlot : blk.startSlot;
      const endSlot = ov ? ov.endSlot : blk.endSlot;
      const dh = dockHubs[dockId];
      const flowType = idx % 2 === 0 ? 'inbound' : 'outbound';
      const durSlots = Math.max(1, endSlot - startSlot);
      const durMin = Math.round((durSlots / 48) * 16 * 60);

      return {
        key: baseKey,
        dockId,
        dockCode: `DOCK-${String(dockId + 1).padStart(2, '0')}`,
        shipmentId: blk.shipmentId,
        truckId: `T${(blk.shipmentId % 14) + 1}`,
        flowType,
        cargoUnits: 18 + ((blk.shipmentId * 7) % 44),
        hubCode: dh.hubCode,
        hubName: dh.hubName,
        startSlot,
        endSlot,
        startLabel: slotToShiftTime(startSlot),
        endLabel: slotToShiftTime(endSlot),
        durationMin: durMin,
        isTardy: blk.isTardy,
        hasConflict: false,
        priority: blk.priority,
      };
    });

    // Live overlap check per dock lane
    const byDock: EnrichedDockSlot[][] = Array.from({ length: dockCount }, () => []);
    for (const s of enriched) byDock[s.dockId].push(s);

    let overlaps = 0;
    for (let d = 0; d < dockCount; d += 1) {
      const list = byDock[d];
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          const a = list[i];
          const b = list[j];
          if (a.startSlot < b.endSlot && a.endSlot > b.startSlot) {
            a.hasConflict = true;
            b.hasConflict = true;
            a.conflictReason = `Overlaps with ${b.truckId} (${b.startLabel}–${b.endLabel})`;
            b.conflictReason = `Overlaps with ${a.truckId} (${a.startLabel}–${a.endLabel})`;
          }
        }
      }
      overlaps += list.filter((s) => s.hasConflict).length;
    }

    const lanes: DockLaneInfo[] = Array.from({ length: dockCount }, (_, d) => {
      const laneBlocks = byDock[d];
      const hasClash = laneBlocks.some((b) => b.hasConflict);
      // Reserve final dock as Maintenance only if completely empty for realism
      const isMaint = d === dockCount - 1 && laneBlocks.length === 0;
      return {
        dockId: d,
        dockCode: `DOCK-${String(d + 1).padStart(2, '0')}`,
        status: hasClash ? 'congested' : isMaint ? 'maintenance' : 'operational',
        hubCode: dockHubs[d].hubCode,
        blocks: laneBlocks,
      };
    });

    const avgDur =
      enriched.length > 0
        ? Math.round(enriched.reduce((sum, s) => sum + s.durationMin, 0) / enriched.length)
        : 0;

    return {
      allLanes: lanes,
      allSlots: enriched,
      conflictCount: overlaps,
      avgTurnaroundMin: avgDur,
    };
  }, [rawBlocks, dockCount, hubRecords, slotOverrides]);

  // Apply search + filter + hub selector cleanly
  const filteredLanes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allLanes
      .map((lane) => {
        if (filter === 'maintenance' && lane.status !== 'maintenance') {
          return { ...lane, blocks: [] };
        }
        if (hubFilter !== 'all' && lane.hubCode !== hubFilter) {
          return null;
        }
        const blocks = lane.blocks.filter((s) => {
          if (filter === 'inbound' && s.flowType !== 'inbound') return false;
          if (filter === 'outbound' && s.flowType !== 'outbound') return false;
          if (filter === 'conflicts' && !s.hasConflict) return false;
          if (!q) return true;
          return (
            s.truckId.toLowerCase().includes(q) ||
            `s-${s.shipmentId}`.includes(q) ||
            s.hubCode.toLowerCase().includes(q) ||
            s.dockCode.toLowerCase().includes(q)
          );
        });
        return { ...lane, blocks };
      })
      .filter((l): l is DockLaneInfo => {
        if (!l) return false;
        if (filter === 'maintenance') return l.status === 'maintenance';
        if (filter === 'conflicts') return l.blocks.length > 0;
        return true;
      });
  }, [allLanes, searchQuery, filter, hubFilter]);

  const occupiedNow = allLanes.filter((l) => l.blocks.length > 0).length;
  const availableNow = Math.max(
    0,
    allLanes.filter((l) => l.status === 'operational' && l.blocks.length === 0).length
  );
  const maintCount = allLanes.filter((l) => l.status === 'maintenance').length;
  const dockUtilPct = sol?.dockUtilizationPct ?? 0;

  // Default-select first conflicting slot (or first slot) so Right Details Drawer feels live immediately
  const selectedSlot = useMemo(() => {
    if (selectedKey) {
      const found = allSlots.find((s) => s.key === selectedKey);
      if (found) return found;
    }
    return allSlots.find((s) => s.hasConflict) ?? allSlots[0] ?? null;
  }, [allSlots, selectedKey]);

  const handleAutoResolve = () => {
    setSlotOverrides({});
    annealWorkerClient.autoResolveDocks();
  };

  // Shift selected slot cleanly to earliest conflict-free open slot on the schedule
  const handleShiftToNextOpenSlot = (slot: EnrichedDockSlot) => {
    const dur = Math.max(1, slot.endSlot - slot.startSlot);
    const others = allSlots.filter((s) => s.key !== slot.key);

    for (let offset = 0; offset < dockCount; offset += 1) {
      const targetDock = (slot.dockId + offset) % dockCount;
      const laneBusy = others
        .filter((s) => s.dockId === targetDock)
        .sort((a, b) => a.startSlot - b.startSlot);

      let candidate = offset === 0 ? slot.startSlot + 1 : 0;
      for (const busy of laneBusy) {
        if (candidate < busy.endSlot && candidate + dur > busy.startSlot) {
          candidate = busy.endSlot;
        }
      }
      if (candidate + dur <= 48) {
        setSlotOverrides((prev) => ({
          ...prev,
          [slot.key]: {
            dockId: targetDock,
            startSlot: candidate,
            endSlot: candidate + dur,
          },
        }));
        return;
      }
    }
  };

  const uniqueDockHubs = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of allLanes) {
      const h = hubRecords.find((x) => x.code === l.hubCode);
      m.set(l.hubCode, h?.name ?? l.hubCode);
    }
    return Array.from(m.entries());
  }, [allLanes, hubRecords]);

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[#060D1C] text-slate-100">
      {/* ZONE 1: TOP KPI BAR */}
      <div className="shrink-0 border-b border-slate-400/16 bg-[#0B1528]/95 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] tabular-nums">
          <button
            type="button"
            onClick={() => setLeftOpenMobile((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1 h-7 rounded-md border border-slate-600/60 bg-slate-800/70 px-2 text-slate-200 cursor-pointer"
          >
            <PanelLeft className="h-3.5 w-3.5" />
            <span>Filters</span>
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-400/16 bg-[#060D1C]/80 px-2 py-1">
            <span className="text-slate-400">Total Bays</span>
            <span className="font-bold text-slate-100">{dockCount}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-1">
            <span className="text-emerald-200">Available</span>
            <span className="font-bold text-[#34D399]">{availableNow}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-400/16 bg-[#060D1C]/80 px-2 py-1">
            <span className="text-slate-400">Occupied</span>
            <span className="font-bold text-[#38BDF8]">{occupiedNow}</span>
          </div>
          <div
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-semibold',
              conflictCount > 0
                ? 'border-[#EF4444]/50 bg-[#EF4444]/14 text-[#F87171]'
                : 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
            )}
          >
            {conflictCount > 0 && <AlertTriangle className="h-3 w-3" />}
            <span>Conflicts</span>
            <span className="font-bold">{conflictCount}</span>
          </div>
          <div className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-slate-400/16 bg-[#060D1C]/80 px-2 py-1">
            <span className="text-slate-400">Avg Turn / Util</span>
            <span className="font-bold text-slate-100">
              {avgTurnaroundMin}m · {dockUtilPct.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1 font-mono text-[10px] font-semibold text-amber-300">
            <Database className="h-3 w-3" />
            <span>Sample / Simulated Data</span>
          </span>

          {/* Crisp View Toggle: 3D Bay View | Compact Gantt Table | 2D Blueprint */}
          <div className="inline-flex items-center rounded-md border border-slate-400/20 bg-[#060D1C] p-0.5 font-mono text-[10px]">
            <button
              type="button"
              onClick={() => setViewMode('3d-bay')}
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 cursor-pointer transition-colors',
                viewMode === '3d-bay'
                  ? 'bg-sky-500/20 text-[#38BDF8] font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              )}
            >
              <Box className="h-3 w-3" />
              <span className="hidden sm:inline">3D Bay View</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('compact-table')}
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 cursor-pointer transition-colors',
                viewMode === 'compact-table'
                  ? 'bg-sky-500/20 text-[#38BDF8] font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              )}
            >
              <Table2 className="h-3 w-3" />
              <span className="hidden sm:inline">Table</span>
            </button>
          </div>

          <ComparisonModeSwitcher />

          <button
            type="button"
            onClick={() => {
              if (viewMode === 'blueprint') setViewMode('3d-bay');
              else setViewMode('blueprint');
              setShowBifurcationStrip(!showBifurcationStrip);
            }}
            className="hidden md:inline-flex items-center gap-1 h-7 rounded-md border border-slate-400/20 bg-[#060D1C] px-2 font-mono text-[10px] text-slate-300 hover:border-sky-400 cursor-pointer"
          >
            <span>Phase Space</span>
            {showBifurcationStrip ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronUp className="h-3 w-3" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setRightOpenMobile((v) => !v)}
            className="xl:hidden inline-flex items-center gap-1 h-7 rounded-md border border-slate-600/60 bg-slate-800/70 px-2 font-mono text-[10.5px] text-slate-200 cursor-pointer"
          >
            <PanelRight className="h-3.5 w-3.5" />
            <span>Slot</span>
          </button>
        </div>
      </div>

      {/* ZONES 2, 3, 4: LEFT CONTROL STRIP | CENTRE DOCK TIMELINE | RIGHT DETAILS DRAWER */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* ZONE 2: LEFT CONTROL STRIP */}
        <aside
          className={cn(
            'shrink-0 border-r border-slate-400/16 bg-[#0B1528]/96 flex flex-col w-[228px] z-30 transition-transform p-3 space-y-3',
            'fixed lg:static inset-y-0 left-0 top-[106px] lg:top-auto',
            leftOpenMobile ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          )}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-300">
              Dock Controls
            </span>
            <button
              type="button"
              onClick={() => setLeftOpenMobile(false)}
              className="lg:hidden text-slate-400 hover:text-white cursor-pointer"
              aria-label="Close Filters"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Truck, shipment or hub..."
              className="w-full h-8 rounded-lg border border-slate-400/20 bg-[#060D1C] pl-8 pr-2.5 font-mono text-[10.5px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          {/* Filter Pills */}
          <div className="space-y-1.5">
            <div className="font-mono text-[9.5px] uppercase tracking-[0.05em] text-slate-400">
              Filter Bays
            </div>
            <div className="flex flex-wrap gap-1 font-mono text-[10px]">
              {(
                [
                  { id: 'all', label: 'All Bays' },
                  { id: 'inbound', label: 'Inbound' },
                  { id: 'outbound', label: 'Outbound' },
                  { id: 'conflicts', label: `Conflicts (${conflictCount})` },
                  { id: 'maintenance', label: `Maintenance (${maintCount})` },
                ] as const
              ).map((pill) => {
                const active = filter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilter(pill.id)}
                    className={cn(
                      'rounded-md border px-2 py-1 cursor-pointer transition-colors',
                      active
                        ? 'border-sky-400/60 bg-sky-500/20 text-sky-200 font-semibold'
                        : 'border-slate-400/16 bg-[#060D1C]/70 text-slate-400 hover:text-slate-200'
                    )}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hub Selector synced with Hub Lattice IDs */}
          <label className="block space-y-1">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.05em] text-slate-400">
              Hub Filter
            </span>
            <select
              value={hubFilter}
              onChange={(e) => setHubFilter(e.target.value)}
              className="w-full h-8 rounded-lg border border-slate-400/20 bg-[#060D1C] px-2 font-mono text-[10.5px] text-slate-100 focus:outline-none focus:border-sky-400"
            >
              <option value="all">All Connected Hubs</option>
              {uniqueDockHubs.map(([code, name]) => (
                <option key={code} value={code}>
                  {code} · {name}
                </option>
              ))}
            </select>
          </label>

          {/* Primary Action: Auto-Resolve Clashes */}
          <div className="pt-2 border-t border-slate-400/14 space-y-2">
            <button
              type="button"
              onClick={handleAutoResolve}
              className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] px-3 font-mono text-[11px] font-semibold text-white cursor-pointer transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Auto-Resolve Clashes</span>
            </button>
            <div className="font-mono text-[9.5px] text-slate-500 leading-snug">
              Re-optimizes overlapping slots via the Web Worker solver while keeping bay capacity valid.
            </div>
          </div>
        </aside>

        {/* ZONE 3: CENTRE DOCK BAY TIMELINE */}
        <div className="flex-1 min-w-0 min-h-0 flex relative overflow-hidden">
          {viewMode === 'blueprint' ? (
            <BlueprintStage />
          ) : (
            <DockSchedule3DStage
              lanes={filteredLanes}
              mode={viewMode}
              selectedKey={selectedSlot?.key ?? null}
              onSelectSlot={(slot) => {
                setSelectedKey(slot.key);
                setRightOpenMobile(true);
              }}
            />
          )}
        </div>

        {/* ZONE 4: RIGHT DETAILS DRAWER (Selected Bay / Slot) */}
        <aside
          className={cn(
            'shrink-0 border-l border-slate-400/16 bg-[#0B1528]/96 flex flex-col w-[276px] z-30 transition-transform',
            'fixed xl:static inset-y-0 right-0 top-[106px] xl:top-auto',
            rightOpenMobile ? 'translate-x-0' : 'translate-x-full xl:translate-x-0'
          )}
        >
          <div className="px-3.5 py-2.5 border-b border-slate-400/16 flex items-center justify-between">
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-300">
              Selected Slot Details
            </span>
            <button
              type="button"
              onClick={() => setRightOpenMobile(false)}
              className="xl:hidden text-slate-400 hover:text-white cursor-pointer"
              aria-label="Close Slot Details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!selectedSlot ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center font-mono text-[11px] text-slate-400">
              Select a dock block to inspect bay timing, cargo &amp; conflict status.
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 font-mono">
              {/* Dock ID & Linked Hub */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-[#38BDF8]">
                    {selectedSlot.dockCode}
                  </span>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[9.5px] font-semibold',
                      selectedSlot.hasConflict
                        ? 'border-[#EF4444]/50 bg-[#EF4444]/15 text-[#F87171]'
                        : selectedSlot.isTardy
                          ? 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#FBBF24]'
                          : 'border-[#10B981]/45 bg-[#10B981]/12 text-[#34D399]'
                    )}
                  >
                    {selectedSlot.hasConflict
                      ? 'Conflict'
                      : selectedSlot.isTardy
                        ? 'Tight Buffer'
                        : 'Confirmed'}
                  </span>
                </div>
                <div className="font-display text-[16px] font-bold text-slate-50">
                  {selectedSlot.truckId} · S-{String(selectedSlot.shipmentId).padStart(2, '0')}
                </div>
                <div className="text-[10px] text-slate-400">
                  {selectedSlot.hubCode} · {selectedSlot.hubName}
                </div>
              </div>

              {/* Conflict Reason Callout */}
              {selectedSlot.hasConflict && selectedSlot.conflictReason && (
                <div className="flex items-start gap-2 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/12 p-2.5 text-[10px] text-red-200 leading-snug">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#EF4444] shrink-0 mt-0.5" />
                  <span>{selectedSlot.conflictReason}</span>
                </div>
              )}

              {/* Timing & Cargo Metrics */}
              <div className="rounded-xl border border-slate-400/16 bg-[#060D1C]/80 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-400">Flow Type</span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 font-semibold',
                      selectedSlot.flowType === 'inbound'
                        ? 'text-[#38BDF8]'
                        : 'text-[#34D399]'
                    )}
                  >
                    {selectedSlot.flowType === 'inbound' ? (
                      <ArrowDownLeft className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    )}
                    {selectedSlot.flowType === 'inbound' ? 'Inbound' : 'Outbound'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-400">Cargo Units</span>
                  <span className="font-bold tabular-nums text-slate-100">
                    {selectedSlot.cargoUnits}u
                  </span>
                </div>

                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-400">Scheduled Window</span>
                  <span className="font-bold tabular-nums text-slate-100">
                    {selectedSlot.startLabel} – {selectedSlot.endLabel}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-slate-400">Turnaround</span>
                  <span className="inline-flex items-center gap-1 font-bold tabular-nums text-[#38BDF8]">
                    <Clock className="h-3 w-3" />
                    {selectedSlot.durationMin} min
                  </span>
                </div>
              </div>

              {/* Action: Shift to Next Open Slot */}
              <button
                type="button"
                onClick={() => handleShiftToNextOpenSlot(selectedSlot)}
                className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 px-3 text-[10.5px] font-semibold text-sky-200 cursor-pointer transition-colors"
              >
                <span>Shift to Next Open Slot</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <div className="pt-2 border-t border-slate-400/14 text-[9.5px] text-slate-500">
                Sample / Simulated Data — no live dock gate sensors connected.
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
