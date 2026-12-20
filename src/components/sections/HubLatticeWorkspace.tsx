import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Box,
  Database,
  PanelLeft,
  PanelRight,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { BlueprintStage } from '@/components/canvas/BlueprintStage';
import { ComparisonModeSwitcher } from '@/components/custom/ComparisonModeSwitcher';
import { EnterpriseHub3DViewport } from '@/components/hub3d/EnterpriseHub3DViewport';
import {
  Hub2DFallbackSchematic,
  Hub3DErrorBoundary,
  isWebGLAvailable,
} from '@/components/hub3d/Hub3DErrorBoundary';
import {
  HUB_STATUS_META,
  buildEnterpriseHubNetwork,
  type EnterpriseHubStatus,
} from '@/components/hub3d/hubNetworkData';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | EnterpriseHubStatus;

export function HubLatticeWorkspace() {
  const {
    selectedHubId,
    setSelectedHubId,
    toggleHubOutage,
    stepSimulation,
    comparisonMode,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );
  const [view3D, setView3D] = useState(true);
  const [densityDemo, setDensityDemo] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [focusNonce, setFocusNonce] = useState(0);
  const [leftOpenMobile, setLeftOpenMobile] = useState(false);
  const [rightOpenMobile, setRightOpenMobile] = useState(false);

  const webglSupported = useMemo(() => isWebGLAvailable(), []);

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const isClassical = comparisonMode === 'classical';
  const qHubSol =
    snapshot?.quantumSolution.kind === 'warehouse' ? snapshot.quantumSolution : null;
  const cHubSol =
    snapshot?.classicalSolution.kind === 'warehouse' ? snapshot.classicalSolution : null;
  const sol = isClassical ? cHubSol : qHubSol;

  const { hubs, lanes } = useMemo(
    () =>
      buildEnterpriseHubNetwork({
        graph: snapshot?.graph,
        solution: sol,
        densityDemo,
      }),
    [snapshot?.graph, sol, densityDemo]
  );

  // Default-select primary core hub on load so details panel is immediately populated
  const activeHub = useMemo(() => {
    if (selectedHubId !== null) {
      const found = hubs.find((h) => h.id === selectedHubId);
      if (found) return found;
    }
    return hubs[0] ?? null;
  }, [hubs, selectedHubId]);

  const effectiveSelectedId = activeHub?.id ?? null;

  const handleSelectAndFocus = (id: number) => {
    setSelectedHubId(id);
    setFocusNonce((n) => n + 1);
    setLeftOpenMobile(false);
    setRightOpenMobile(true);
  };

  // KPI aggregations
  const stats = useMemo(() => {
    const counts = {
      total: hubs.length,
      operational: 0,
      congested: 0,
      lowStock: 0,
      inactive: 0,
    };
    let totalCap = 0;
    let totalInv = 0;
    for (const h of hubs) {
      if (h.status === 'operational') counts.operational += 1;
      else if (h.status === 'congested') counts.congested += 1;
      else if (h.status === 'low-stock') counts.lowStock += 1;
      else counts.inactive += 1;
      totalCap += h.capacity;
      totalInv += h.inventory;
    }
    const avgUtil = totalCap > 0 ? (totalInv / totalCap) * 100 : 0;
    const activeLanes = lanes.filter((l) => l.status !== 'inactive').length;
    return {
      ...counts,
      totalCap,
      totalInv,
      avgUtil,
      activeLanes,
    };
  }, [hubs, lanes]);

  const filteredHubs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hubs.filter((h) => {
      if (statusFilter !== 'all' && h.status !== statusFilter) return false;
      if (!q) return true;
      return (
        h.code.toLowerCase().includes(q) ||
        h.name.toLowerCase().includes(q) ||
        h.location.toLowerCase().includes(q) ||
        h.zone.toLowerCase().includes(q)
      );
    });
  }, [hubs, searchQuery, statusFilter]);

  const canToggleOutage = Boolean(activeHub && !activeHub.isDensityFeeder);
  const rawCandidateHub = activeHub
    ? snapshot?.graph.candidateHubs.find((c) => c.id === activeHub.id)
    : undefined;

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[#060D1C] text-slate-100">
      {/* ZONE 1: TOP BAR (Logistics KPIs & Network Statistics + Data Source Badge) */}
      <div className="shrink-0 border-b border-slate-400/16 bg-[#0B1528]/95 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] tabular-nums">
          {/* Mobile Drawer Toggles */}
          <button
            type="button"
            onClick={() => setLeftOpenMobile((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1 h-7 rounded-md border border-slate-600/60 bg-slate-800/70 px-2 text-slate-200 cursor-pointer"
          >
            <PanelLeft className="h-3.5 w-3.5" />
            <span>Hubs</span>
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-400/16 bg-[#060D1C]/80 px-2 py-1">
            <span className="text-slate-400">Total Hubs</span>
            <span className="font-bold text-slate-100">{stats.total}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            <span className="text-emerald-200">Operational</span>
            <span className="font-bold text-[#34D399]">{stats.operational}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#EF4444]/30 bg-[#EF4444]/10 px-2 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
            <span className="text-red-200">Congested</span>
            <span className="font-bold text-[#F87171]">{stats.congested}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
            <span className="text-amber-200">Low-Stock</span>
            <span className="font-bold text-[#FBBF24]">{stats.lowStock}</span>
          </div>
          <div className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-slate-500/35 bg-slate-700/25 px-2 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[#64748B]" />
            <span className="text-slate-300">Inactive</span>
            <span className="font-bold text-slate-200">{stats.inactive}</span>
          </div>
          <div className="hidden xl:inline-flex items-center gap-1.5 rounded-md border border-slate-400/16 bg-[#060D1C]/80 px-2 py-1">
            <span className="text-slate-400">Cap / Inv</span>
            <span className="font-bold text-slate-100">
              {stats.totalInv.toLocaleString()} / {stats.totalCap.toLocaleString()}u
            </span>
          </div>
          <div className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-slate-400/16 bg-[#060D1C]/80 px-2 py-1">
            <span className="text-slate-400">Avg Util</span>
            <span className="font-bold text-[#38BDF8]">{stats.avgUtil.toFixed(1)}%</span>
          </div>
          <div className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-slate-400/16 bg-[#060D1C]/80 px-2 py-1">
            <span className="text-slate-400">Active Lanes</span>
            <span className="font-bold text-slate-100">{stats.activeLanes}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1 font-mono text-[10px] font-semibold text-amber-300">
            <Database className="h-3 w-3" />
            <span>Sample / Simulated Data</span>
          </span>

          <button
            type="button"
            onClick={() => setView3D((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1 h-7 rounded-md border px-2 font-mono text-[10.5px] font-semibold cursor-pointer transition-colors',
              view3D
                ? 'border-sky-400/50 bg-sky-500/15 text-[#38BDF8]'
                : 'border-slate-600/60 bg-slate-800/70 text-slate-300'
            )}
          >
            <Box className="h-3.5 w-3.5" />
            <span>{view3D ? '3D Network' : '2D Blueprint'}</span>
          </button>

          <ComparisonModeSwitcher />

          <button
            type="button"
            onClick={() => setRightOpenMobile((v) => !v)}
            className="xl:hidden inline-flex items-center gap-1 h-7 rounded-md border border-slate-600/60 bg-slate-800/70 px-2 font-mono text-[10.5px] text-slate-200 cursor-pointer"
          >
            <PanelRight className="h-3.5 w-3.5" />
            <span>Details</span>
          </button>
        </div>
      </div>

      {/* ZONES 2, 3, 4: LEFT PANEL | CENTRE 3D VIEWPORT | RIGHT DETAILS PANEL */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* ZONE 2: LEFT PANEL (Hub List, Search & Filters) */}
        <aside
          className={cn(
            'shrink-0 border-r border-slate-400/16 bg-[#0B1528]/96 flex flex-col w-[228px] z-30 transition-transform',
            'fixed lg:static inset-y-0 left-0 top-[106px] lg:top-auto',
            leftOpenMobile ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          )}
        >
          <div className="p-2.5 border-b border-slate-400/16 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-300">
                Hub Directory ({filteredHubs.length})
              </span>
              <button
                type="button"
                onClick={() => setLeftOpenMobile(false)}
                className="lg:hidden text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close Hub Directory"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Instant Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, name or zone..."
                className="w-full h-8 rounded-lg border border-slate-400/20 bg-[#060D1C] pl-8 pr-2.5 font-mono text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>

            {/* One-Click Status Filter Pills with Counts */}
            <div className="flex flex-wrap gap-1 font-mono text-[9.5px]">
              {(
                [
                  { id: 'all', label: 'All', count: stats.total },
                  { id: 'operational', label: 'Operational', count: stats.operational },
                  { id: 'congested', label: 'Congested', count: stats.congested },
                  { id: 'low-stock', label: 'Low-Stock', count: stats.lowStock },
                  { id: 'inactive', label: 'Inactive', count: stats.inactive },
                ] as const
              ).map((pill) => {
                const active = statusFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setStatusFilter(pill.id)}
                    className={cn(
                      'rounded-md border px-1.5 py-0.5 cursor-pointer transition-colors tabular-nums',
                      active
                        ? 'border-sky-400/60 bg-sky-500/20 text-sky-200 font-semibold'
                        : 'border-slate-400/16 bg-[#060D1C]/70 text-slate-400 hover:text-slate-200'
                    )}
                  >
                    {pill.label} ({pill.count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scannable Hub Rows */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {filteredHubs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-600/60 p-4 text-center font-mono text-[10.5px] text-slate-400">
                No hubs match your filter.
              </div>
            ) : (
              filteredHubs.map((h) => {
                const meta = HUB_STATUS_META[h.status];
                const isSelected = h.id === effectiveSelectedId;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleSelectAndFocus(h.id)}
                    className={cn(
                      'w-full rounded-lg border p-2 text-left transition-colors cursor-pointer space-y-1.5',
                      isSelected
                        ? 'border-sky-400/70 bg-sky-500/12'
                        : 'border-slate-400/14 bg-[#060D1C]/65 hover:border-slate-400/40'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={cn('h-2 w-2 rounded-full shrink-0', meta.dotClass)}
                        />
                        <span className="font-mono text-[10.5px] font-bold text-slate-100 truncate">
                          {h.code}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-300">
                        {h.utilizationPct}%
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300 truncate leading-tight">
                      {h.name}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={cn('h-full rounded-full transition-all', meta.barClass)}
                        style={{ width: `${Math.min(100, h.utilizationPct)}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* ZONE 3: CENTRE (Interactive 3D Hub Network) */}
        <div className="flex-1 min-w-0 min-h-0 flex relative overflow-hidden">
          {view3D ? (
            webglSupported ? (
              <Hub3DErrorBoundary
                fallback={
                  <Hub2DFallbackSchematic
                    hubs={hubs}
                    lanes={lanes}
                    selectedHubId={effectiveSelectedId}
                    onSelectHub={handleSelectAndFocus}
                    reason="3D rendering encountered an error — displaying 2D schematic"
                  />
                }
              >
                <EnterpriseHub3DViewport
                  hubs={hubs}
                  lanes={lanes}
                  selectedHubId={effectiveSelectedId}
                  onSelectHub={handleSelectAndFocus}
                  focusNonce={focusNonce}
                  densityDemo={densityDemo}
                  onToggleDensityDemo={() => setDensityDemo((v) => !v)}
                />
              </Hub3DErrorBoundary>
            ) : (
              <Hub2DFallbackSchematic
                hubs={hubs}
                lanes={lanes}
                selectedHubId={effectiveSelectedId}
                onSelectHub={handleSelectAndFocus}
              />
            )
          ) : (
            <BlueprintStage />
          )}
        </div>

        {/* ZONE 4: RIGHT PANEL (Selected Hub Details — all 10 required fields) */}
        <aside
          className={cn(
            'shrink-0 border-l border-slate-400/16 bg-[#0B1528]/96 flex flex-col w-[276px] z-30 transition-transform',
            'fixed xl:static inset-y-0 right-0 top-[106px] xl:top-auto',
            rightOpenMobile ? 'translate-x-0' : 'translate-x-full xl:translate-x-0'
          )}
        >
          <div className="px-3.5 py-2.5 border-b border-slate-400/16 flex items-center justify-between">
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-300">
              Selected Hub Details
            </span>
            <button
              type="button"
              onClick={() => setRightOpenMobile(false)}
              className="xl:hidden text-slate-400 hover:text-white cursor-pointer"
              aria-label="Close Details Panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!activeHub ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center font-mono text-[11px] text-slate-400">
              Select a hub in the 3D network or list to inspect capacity &amp; lanes
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
              {/* 1. Hub ID, Location & Zone + 10. Operational Status */}
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-bold text-[#38BDF8]">
                      {activeHub.code}
                    </div>
                    <h3 className="font-display text-[16px] font-bold text-slate-50 leading-tight truncate">
                      {activeHub.name}
                    </h3>
                  </div>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold shrink-0',
                      HUB_STATUS_META[activeHub.status].badgeClass
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        HUB_STATUS_META[activeHub.status].dotClass
                      )}
                    />
                    {HUB_STATUS_META[activeHub.status].label}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-400">
                  <span>{activeHub.location}</span>
                  <span>·</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                    {activeHub.zone}
                  </span>
                </div>

                {activeHub.statusNote && (
                  <div className="flex items-start gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 p-2 font-mono text-[10px] text-amber-200 leading-snug">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#F59E0B]" />
                    <span>{activeHub.statusNote}</span>
                  </div>
                )}
              </div>

              {/* 2, 3, 4, 5. Capacity / Inventory / Available / Utilization % Bar */}
              <div className="rounded-xl border border-slate-400/16 bg-[#060D1C]/80 p-3 space-y-2.5">
                <div className="grid grid-cols-3 gap-2 font-tabular text-center">
                  <div>
                    <div className="font-mono text-[9px] text-slate-400">Capacity</div>
                    <div className="font-mono text-[12.5px] font-bold text-slate-100">
                      {activeHub.capacity}u
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[9px] text-slate-400">Inventory</div>
                    <div className="font-mono text-[12.5px] font-bold text-[#38BDF8]">
                      {activeHub.inventory}u
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[9px] text-slate-400">Available</div>
                    <div className="font-mono text-[12.5px] font-bold text-[#34D399]">
                      {activeHub.available}u
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-slate-400">Inventory Utilization</span>
                    <span className="font-bold tabular-nums text-slate-100">
                      {activeHub.utilizationPct}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        HUB_STATUS_META[activeHub.status].barClass
                      )}
                      style={{ width: `${Math.min(100, activeHub.utilizationPct)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* 6. Incoming & Outgoing Trucks + 7. Pending Shipments */}
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="rounded-lg border border-slate-400/16 bg-[#060D1C]/75 p-2.5 space-y-1">
                  <div className="inline-flex items-center gap-1 text-[9.5px] text-slate-400">
                    <ArrowDownLeft className="h-3 w-3 text-[#38BDF8]" />
                    <span>Incoming Trucks</span>
                  </div>
                  <div className="text-[14px] font-bold tabular-nums text-slate-100">
                    {activeHub.incomingTrucks.length}
                  </div>
                  <div className="text-[9.5px] text-slate-400 truncate">
                    {activeHub.incomingTrucks.length > 0
                      ? activeHub.incomingTrucks.join(', ')
                      : 'None'}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-400/16 bg-[#060D1C]/75 p-2.5 space-y-1">
                  <div className="inline-flex items-center gap-1 text-[9.5px] text-slate-400">
                    <ArrowUpRight className="h-3 w-3 text-[#34D399]" />
                    <span>Outgoing Trucks</span>
                  </div>
                  <div className="text-[14px] font-bold tabular-nums text-slate-100">
                    {activeHub.outgoingTrucks.length}
                  </div>
                  <div className="text-[9.5px] text-slate-400 truncate">
                    {activeHub.outgoingTrucks.length > 0
                      ? activeHub.outgoingTrucks.join(', ')
                      : 'None'}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-400/16 bg-[#060D1C]/75 px-3 py-2 font-mono text-[10.5px]">
                <span className="text-slate-400">Pending Shipments</span>
                <span className="font-bold tabular-nums text-slate-100">
                  {activeHub.pendingShipments} orders
                </span>
              </div>

              {/* 8. Dock Availability + Mini Bay Dots */}
              <div className="rounded-lg border border-slate-400/16 bg-[#060D1C]/75 p-2.5 space-y-2">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-slate-400">Dock Availability</span>
                  <span className="font-bold tabular-nums text-slate-100">
                    {activeHub.docksAvailable} / {activeHub.docksTotal} bays available
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: activeHub.docksTotal }).map((_, i) => {
                    const free = i < activeHub.docksAvailable;
                    return (
                      <span
                        key={i}
                        title={free ? `Bay ${i + 1}: Available` : `Bay ${i + 1}: Occupied`}
                        className={cn(
                          'h-2.5 w-5 rounded-sm border',
                          free
                            ? 'border-[#10B981]/60 bg-[#10B981]/45'
                            : 'border-slate-600 bg-slate-800'
                        )}
                      />
                    );
                  })}
                </div>
              </div>

              {/* 9. Connected Hubs (Clickable neighbor chips) */}
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-slate-400">
                  Connected Hubs ({activeHub.connectedHubIds.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeHub.connectedHubIds.map((nid) => {
                    const neighbor = hubs.find((h) => h.id === nid);
                    if (!neighbor) return null;
                    return (
                      <button
                        key={nid}
                        type="button"
                        onClick={() => handleSelectAndFocus(neighbor.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-400/22 bg-[#060D1C] hover:border-sky-400/70 px-2 py-1 font-mono text-[10px] text-slate-200 cursor-pointer transition-colors"
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            HUB_STATUS_META[neighbor.status].dotClass
                          )}
                        />
                        <span>{neighbor.code}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Actions: Rebalance & Outage Toggle */}
              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepSimulation()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] px-2.5 font-mono text-[10.5px] font-semibold text-white cursor-pointer transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Rebalance</span>
                </button>
                {canToggleOutage && rawCandidateHub && (
                  <button
                    type="button"
                    onClick={() =>
                      toggleHubOutage(
                        rawCandidateHub.id,
                        rawCandidateHub.x,
                        rawCandidateHub.y,
                        rawCandidateHub.label
                      )
                    }
                    className={cn(
                      'inline-flex items-center justify-center gap-1 h-8 rounded-lg border px-2.5 font-mono text-[10.5px] font-semibold cursor-pointer transition-colors',
                      activeHub.status === 'inactive'
                        ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#34D399]'
                        : 'border-[#EF4444]/50 bg-[#EF4444]/15 text-[#F87171]'
                    )}
                  >
                    {activeHub.status === 'inactive' ? (
                      <>
                        <Power className="h-3.5 w-3.5" />
                        <span>Restore</span>
                      </>
                    ) : (
                      <>
                        <PowerOff className="h-3.5 w-3.5" />
                        <span>Outage</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Honest Data Source Footer */}
              <div className="pt-2 border-t border-slate-400/14 font-mono text-[9.5px] text-slate-500">
                Sample / Simulated Data — no live ERP telemetry connected.
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
