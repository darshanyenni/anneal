import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Plus,
  Radio,
  Route,
  Search,
  Sparkles,
  Truck,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { VIZAG_AP_HUBS } from '@/data/defaultVizagShipments';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { formatINR } from '@/utils/currency';
import { cn } from '@/lib/utils';

interface OperationsCommandSectionsProps {
  snapshot: WorkerSnapshot | null;
}

export function OperationsCommandSections({ snapshot }: OperationsCommandSectionsProps) {
  const {
    fleet,
    truckLocations,
    incidents,
    resolveIncident,
    disruptions,
    clearDisruptions,
    lastSchedulingSummary,
    telemetry,
    status,
    fleetPlaying,
    simulateLiveMovement,
    fuelPricePerL,
    fuelEfficiencyKmPerL,
    setComparisonMode,
    igniteAnneal,
    setActiveSection,
    openTruckDrawer,
    updateTruckLocation,
    addShipment,
  } = useSimulationStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const [orderName, setOrderName] = useState('');
  const [orderDemand, setOrderDemand] = useState('18');
  const [orderPriority, setOrderPriority] = useState<'1' | '2' | '3'>('2');
  const [orderWindowEnd, setOrderWindowEnd] = useState('18');
  const [orderSavedMsg, setOrderSavedMsg] = useState('');

  const graph = snapshot?.graph;
  const nodes = graph?.nodes ?? [];
  const qSol = snapshot?.quantumSolution.kind === 'routing' ? snapshot.quantumSolution : null;
  const cSol = snapshot?.classicalSolution.kind === 'routing' ? snapshot.classicalSolution : null;

  const delayedTrucks = Object.values(truckLocations).filter(
    (t) => t.status === 'Delayed'
  );
  const enRouteCount = Object.values(truckLocations).filter(
    (t) => t.status === 'En Route'
  ).length;
  const idleCount = Object.values(truckLocations).filter(
    (t) => t.status === 'At Depot'
  ).length;
  const openIncidents = incidents.filter((i) => !i.resolved);
  const dockConflicts = lastSchedulingSummary?.dockConflicts ?? 0;

  const cDist = cSol?.totalDistanceKm ?? 0;
  const qDist = qSol?.totalDistanceKm ?? 0;
  const fuelSavingsInr =
    (Math.max(0, cDist - qDist) / Math.max(0.5, fuelEfficiencyKmPerL)) * fuelPricePerL;
  const onTimePct = lastSchedulingSummary?.onTimeRatePct ?? 100;
  const pendingStops = Math.max(0, nodes.length - 1);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const items: Array<{
      id: string;
      kind: 'Truck' | 'Order' | 'Hub';
      label: string;
      sub: string;
      onClick: () => void;
    }> = [];

    fleet.forEach((v, idx) => {
      const tKey = `T${idx + 1}`;
      if (tKey.toLowerCase().includes(q) || v.id.toLowerCase().includes(q)) {
        items.push({
          id: `truck-${tKey}`,
          kind: 'Truck',
          label: `${tKey} · ${v.id}`,
          sub: truckLocations[tKey]?.locationLabel ?? v.homeHubLabel,
          onClick: () => openTruckDrawer(tKey),
        });
      }
    });

    nodes.slice(1).forEach((nd) => {
      const code = `KG-${String(nd.id).padStart(3, '0')}`;
      if (
        nd.label.toLowerCase().includes(q) ||
        code.toLowerCase().includes(q) ||
        String(nd.id) === q
      ) {
        const assignedIdx = qSol?.routes.findIndex((r) => r.includes(nd.id)) ?? -1;
        items.push({
          id: `order-${nd.id}`,
          kind: 'Order',
          label: `${code} · ${nd.label}`,
          sub: `${nd.demand}u · ${assignedIdx >= 0 ? `T${assignedIdx + 1}` : 'Unassigned'}`,
          onClick: () => {
            if (assignedIdx >= 0) {
              openTruckDrawer(`T${assignedIdx + 1}`);
            } else {
              setActiveSection('shipments');
            }
          },
        });
      }
    });

    VIZAG_AP_HUBS.forEach((hub) => {
      if (hub.label.toLowerCase().includes(q)) {
        items.push({
          id: `hub-${hub.label}`,
          kind: 'Hub',
          label: hub.label,
          sub: `${hub.lat.toFixed(3)}, ${hub.lng.toFixed(3)}`,
          onClick: () => setActiveSection('warehouse'),
        });
      }
    });

    return items.slice(0, 6);
  }, [searchQuery, fleet, nodes, qSol, truckLocations, openTruckDrawer, setActiveSection]);

  const handleQuickAddOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const label = orderName.trim();
    if (!label) return;
    const demand = Math.max(1, Number(orderDemand) || 15);
    const winEnd = Math.max(6, Math.min(24, Number(orderWindowEnd) || 18));
    addShipment({
      label,
      x: 0.25 + Math.random() * 0.5,
      y: 0.25 + Math.random() * 0.5,
      demand,
      priority: Number(orderPriority) as 1 | 2 | 3,
      windowStart: Math.max(1, winEnd - 6),
      windowEnd: winEnd,
    });
    setOrderName('');
    setOrderSavedMsg(`Added "${label}" (${demand}u)`);
    setTimeout(() => setOrderSavedMsg(''), 2200);
  };

  const exceptionCount =
    delayedTrucks.length + disruptions.length + openIncidents.length + (dockConflicts > 0 ? 1 : 0);

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Exceptions & Live Alerts */}
        <div className="nexus-glass-panel rounded-xl border p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[#FF8C1A]">
              <AlertTriangle className="h-4 w-4" />
              <span>1. Exceptions &amp; Live Alerts</span>
            </h3>
            <span
              className={cn(
                'rounded-full border px-2 py-0.5 font-tabular text-[10px] font-bold',
                exceptionCount > 0
                  ? 'border-[#EF4444]/45 bg-[#EF4444]/15 text-[#EF4444]'
                  : 'border-[#00E58F]/45 bg-[#00E58F]/15 text-[#00E58F]'
              )}
            >
              {exceptionCount} Active
            </span>
          </div>

          <div className="space-y-2 font-mono text-[11px]">
            {exceptionCount === 0 && (
              <div className="rounded-lg border border-[#00E58F]/35 bg-[#00E58F]/10 px-3 py-2.5 flex items-center gap-2 text-[#00E58F]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>All Visakhapatnam–AP routes, hubs &amp; dock bays operating nominally.</span>
              </div>
            )}

            {delayedTrucks.map((dt) => (
              <div
                key={dt.truckId}
                className="rounded-lg border border-[#FF8C1A]/45 bg-[#FF8C1A]/12 px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="text-[#FF8C1A] font-semibold truncate">
                  DELAYED: {dt.truckId} near {dt.locationLabel}
                </span>
                <button
                  type="button"
                  onClick={() => openTruckDrawer(dt.truckId)}
                  className="text-[10px] text-[#00D8FF] hover:underline shrink-0 cursor-pointer"
                >
                  Inspect →
                </button>
              </div>
            ))}

            {disruptions.map((d) => (
              <div
                key={d.id}
                className="rounded-lg border border-[#EF4444]/45 bg-[#EF4444]/12 px-3 py-2 flex items-center justify-between gap-2 text-[#FCA5A5]"
              >
                <span className="truncate">DISRUPTION: {d.label}</span>
                <button
                  type="button"
                  onClick={() => setActiveSection('routing')}
                  className="text-[10px] text-[#00D8FF] hover:underline shrink-0 cursor-pointer"
                >
                  View Map →
                </button>
              </div>
            ))}

            {dockConflicts > 0 && (
              <div className="rounded-lg border border-[#FF8C1A]/45 bg-[#FF8C1A]/12 px-3 py-2 text-[#FF8C1A]">
                DOCK CLASH: {dockConflicts} bay conflict(s) detected across DOCK-01..08
              </div>
            )}

            {openIncidents.slice(0, 2).map((inc) => (
              <div
                key={inc.id}
                className="rounded-lg border border-[#EF4444]/45 bg-[#EF4444]/12 px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="text-[#FCA5A5] truncate">
                  {inc.id} ({inc.truckId}): {inc.description}
                </span>
                <span className="rounded bg-[#EF4444]/25 px-1.5 py-0.5 text-[9px] text-[#FCA5A5] shrink-0">
                  {inc.severity}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Quick Actions Queue */}
        <div className="nexus-glass-panel rounded-xl border p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[#00D8FF]">
              <Zap className="h-4 w-4" />
              <span>2. Quick Actions Queue</span>
            </h3>
            <span className="font-mono text-[10px] text-[var(--ink-muted)]">
              1-Click Dispatch Controls
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Button
              type="button"
              onClick={() => {
                setComparisonMode('quantum');
                setActiveSection('routing');
                igniteAnneal();
              }}
              className="h-10 justify-start gap-2 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] text-white font-mono text-[11px] font-semibold cursor-pointer"
            >
              <Route className="h-3.5 w-3.5" />
              <span>Switch Backup Route</span>
            </Button>

            <Button
              type="button"
              onClick={() => {
                const target = delayedTrucks[0]?.truckId ?? 'T1';
                updateTruckLocation(target, {
                  status: 'En Route',
                  locationLabel: 'Reassigned · Vizag Bypass',
                });
                openTruckDrawer(target);
              }}
              className="h-10 justify-start gap-2 rounded-lg border border-[#00D8FF]/45 bg-[#04081A]/75 hover:bg-[#1E6BFF]/20 text-[#00D8FF] font-mono text-[11px] font-semibold cursor-pointer"
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Reassign Truck</span>
            </Button>

            <Button
              type="button"
              onClick={() => {
                setComparisonMode('quantum');
                setActiveSection('scheduling');
                igniteAnneal();
              }}
              className="h-10 justify-start gap-2 rounded-lg border border-[#7C3AED]/50 bg-[#7C3AED]/20 hover:bg-[#7C3AED]/35 text-[#E9D5FF] font-mono text-[11px] font-semibold cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C4B5FD]" />
              <span>Resolve Dock</span>
            </Button>

            <Button
              type="button"
              onClick={() => {
                if (openIncidents[0]) {
                  resolveIncident(openIncidents[0].id);
                } else if (disruptions.length > 0) {
                  clearDisruptions();
                } else {
                  setActiveSection('routing');
                }
              }}
              className="h-10 justify-start gap-2 rounded-lg border border-[#00E58F]/45 bg-[#00E58F]/15 hover:bg-[#00E58F]/25 text-[#00E58F] font-mono text-[11px] font-semibold cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {openIncidents[0]
                  ? `Mark ${openIncidents[0].id} Handled`
                  : disruptions.length > 0
                    ? 'Clear Chaos & Handled'
                    : 'Mark Handled'}
              </span>
            </Button>
          </div>
        </div>
      </div>

      {/* 3. SLA, Cost & Capacity + 5. System Speed & Mode Status */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 nexus-glass-panel rounded-xl border p-4 space-y-2.5">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[#00E58F]">
            3. SLA, Cost &amp; Capacity
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-tabular">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/75 p-2.5">
              <div className="font-mono text-[9.5px] text-[var(--ink-muted)]">On-Time SLA %</div>
              <div className="text-lg font-bold text-[#00E58F]">{onTimePct.toFixed(1)}%</div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/75 p-2.5">
              <div className="font-mono text-[9.5px] text-[var(--ink-muted)]">Fuel Savings (₹)</div>
              <div className="text-lg font-bold text-[#00D8FF]">{formatINR(fuelSavingsInr)}</div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/75 p-2.5">
              <div className="font-mono text-[9.5px] text-[var(--ink-muted)]">Active / Idle / Alert</div>
              <div className="text-sm font-bold text-[var(--ink-primary)] mt-1">
                <span className="text-[#00E58F]">{enRouteCount}</span> /{' '}
                <span className="text-[var(--ink-secondary)]">{idleCount}</span> /{' '}
                <span className="text-[#FF8C1A]">{delayedTrucks.length}</span>
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/75 p-2.5">
              <div className="font-mono text-[9.5px] text-[var(--ink-muted)]">Pending Stops</div>
              <div className="text-lg font-bold text-[#C4B5FD]">{pendingStops}</div>
            </div>
          </div>
        </div>

        {/* 5. System Speed & Mode Status */}
        <div className="nexus-glass-panel rounded-xl border p-4 flex flex-col justify-between gap-2.5">
          <h3 className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[#60A5FA]">
            <Cpu className="h-4 w-4" />
            <span>5. System Speed &amp; Mode Status</span>
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00E58F]/45 bg-[#00E58F]/15 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#00E58F]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#00E58F]" />
              {status === 'annealing' ? 'Optimizer Annealing' : 'Optimizer Ready'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#00D8FF]/45 bg-[#00D8FF]/12 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#00D8FF]">
              <Radio className="h-3 w-3" />
              {fleetPlaying || simulateLiveMovement ? 'Simulated GPS: Active' : 'Simulated GPS'}
            </span>
            <span className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 py-1 font-tabular text-[10px] font-semibold text-[var(--ink-primary)]">
              Solve: {telemetry.convergenceMs !== null ? `${Math.round(telemetry.convergenceMs)} ms` : '— ms'}
            </span>
            <span className="inline-flex items-center rounded-full border border-[#7C3AED]/45 bg-[#7C3AED]/15 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#C4B5FD]">
              {annealWorkerClient.getExecutionMode() === 'worker' ? 'Web Worker' : 'Sync Fallback'}
            </span>
          </div>
        </div>
      </div>

      {/* 4. Fast Order Entry & Instant Search */}
      <div className="nexus-glass-panel rounded-xl border p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-primary)]">
            4. Fast Order Entry &amp; Instant Search
          </h3>
          <Button
            type="button"
            onClick={() => setQuickOpen((v) => !v)}
            className="h-8 gap-1.5 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] text-white font-mono text-[11px] font-semibold px-3 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{quickOpen ? 'Close Add Shipment' : 'Add Shipment (Tab + Enter)'}</span>
          </Button>
        </div>

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-[#00D8FF] absolute left-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Instant search: Truck ID (T1..T8), Order code (KG-001), or Vizag/AP hub (Gajuwaka, Vijayawada)..."
            className="w-full h-9 rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/75 pl-9 pr-3 font-mono text-[11.5px] text-[var(--ink-primary)] focus:outline-none focus:ring-1 focus:ring-[#00D8FF]"
          />
        </div>

        {searchResults.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {searchResults.map((res) => (
              <button
                key={res.id}
                type="button"
                onClick={res.onClick}
                className="rounded-lg border border-[#00D8FF]/35 bg-[var(--bg-recessed)]/85 hover:border-[#00D8FF] px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-mono text-[11px] font-semibold text-[var(--ink-primary)] truncate">
                    {res.label}
                  </div>
                  <div className="font-mono text-[9.5px] text-[var(--ink-muted)] truncate">
                    {res.sub}
                  </div>
                </div>
                <span className="rounded bg-[#1E6BFF]/25 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#60A5FA] shrink-0">
                  {res.kind}
                </span>
              </button>
            ))}
          </div>
        )}

        {quickOpen && (
          <form
            onSubmit={handleQuickAddOrder}
            className="rounded-xl border border-[#00D8FF]/35 bg-[#04081A]/70 p-3 grid grid-cols-1 sm:grid-cols-5 gap-2 items-end"
          >
            <label className="sm:col-span-2 space-y-1">
              <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                Destination / Hub
              </span>
              <input
                type="text"
                required
                value={orderName}
                onChange={(e) => setOrderName(e.target.value)}
                placeholder="e.g., Gajuwaka SEZ Drop"
                className="w-full h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                Cargo Units
              </span>
              <input
                type="number"
                min="1"
                max="150"
                value={orderDemand}
                onChange={(e) => setOrderDemand(e.target.value)}
                className="w-full h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[11px] text-[var(--ink-primary)]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                Priority / Window End
              </span>
              <div className="flex gap-1.5">
                <select
                  value={orderPriority}
                  onChange={(e) => setOrderPriority(e.target.value as '1' | '2' | '3')}
                  className="flex-1 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 font-mono text-[11px] text-[var(--ink-primary)]"
                >
                  <option value="1">P1</option>
                  <option value="2">P2</option>
                  <option value="3">P3</option>
                </select>
                <input
                  type="number"
                  min="6"
                  max="24"
                  value={orderWindowEnd}
                  onChange={(e) => setOrderWindowEnd(e.target.value)}
                  className="w-14 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 font-tabular text-[11px] text-[var(--ink-primary)]"
                />
              </div>
            </label>
            <Button
              type="submit"
              className="h-8 bg-[#00C878] hover:bg-[#059669] text-[#04081A] font-mono text-[11px] font-bold cursor-pointer"
            >
              Save (Enter)
            </Button>
          </form>
        )}
        {orderSavedMsg && (
          <div className="font-mono text-[11px] text-[#00E58F]">{orderSavedMsg}</div>
        )}
      </div>
    </section>
  );
}
