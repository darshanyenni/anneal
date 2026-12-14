import { useEffect, useState } from 'react';
import { Pencil, Plus, Wrench } from 'lucide-react';
import { DisruptionIcon, TruckIcon } from '@/components/icons/LogisticsIcons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { FleetVehicle, WorkerSnapshot } from '@/types/simulation';
import { formatINR } from '@/utils/currency';
import { cn } from '@/lib/utils';

export function FleetShipmentsView() {
  const {
    fleet,
    fuelPricePerL,
    addVehicle,
    updateVehicle,
    toggleVehicleStatus,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const [formOpen, setFormOpen] = useState(false);
  const [editingVeh, setEditingVeh] = useState<FleetVehicle | null>(null);
  const [vId, setVId] = useState('');
  const [vType, setVType] = useState('Box Truck 12T');
  const [vHub, setVHub] = useState('MAIN DEPOT');
  const [vCap, setVCap] = useState('158');
  const [vFuelType, setVFuelType] = useState('Diesel');
  const [vEff, setVEff] = useState('6.5');
  const [formError, setFormError] = useState('');

  const graph = snapshot?.graph;
  const nodes = graph?.nodes ?? [];
  const totalDemand = nodes.slice(1).reduce((s, n) => s + n.demand, 0);
  const activeVehicles = fleet.filter((v) => v.status === 'active');
  const totalActiveCap = activeVehicles.reduce((s, v) => s + v.maxCapacity, 0);
  const capacityShortfall = Math.max(0, totalDemand - totalActiveCap);

  const qRoute =
    snapshot?.quantumSolution.kind === 'routing' ? snapshot.quantumSolution : null;

  let activeCursor = 0;

  const openAdd = () => {
    setEditingVeh(null);
    setVId(`TRUCK-${String(fleet.length + 1).padStart(2, '0')}`);
    setVType('Box Truck 12T');
    setVHub(nodes[0]?.label || 'MAIN DEPOT');
    setVCap('158');
    setVFuelType('Diesel');
    setVEff('6.5');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (v: FleetVehicle) => {
    setEditingVeh(v);
    setVId(v.id);
    setVType(v.type);
    setVHub(v.homeHubLabel);
    setVCap(String(v.maxCapacity));
    setVFuelType(v.fuelType);
    setVEff(String(v.fuelEfficiencyKmPerL));
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cap = Number(vCap);
    const eff = Number(vEff);
    if (!vId.trim() || !vType.trim()) {
      setFormError('Vehicle ID and Type are required.');
      return;
    }
    if (!Number.isFinite(cap) || cap < 20) {
      setFormError('Max Capacity must be at least 20 units.');
      return;
    }
    if (!Number.isFinite(eff) || eff <= 0) {
      setFormError('Fuel efficiency (km/L) must be positive.');
      return;
    }
    if (editingVeh) {
      updateVehicle(editingVeh.id, {
        type: vType.trim(),
        homeHubLabel: vHub.trim(),
        maxCapacity: cap,
        fuelType: vFuelType.trim(),
        fuelEfficiencyKmPerL: eff,
      });
    } else {
      addVehicle({
        id: vId.trim(),
        type: vType.trim(),
        homeHubLabel: vHub.trim(),
        maxCapacity: cap,
        fuelType: vFuelType.trim(),
        fuelEfficiencyKmPerL: eff,
      });
    }
    setFormOpen(false);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-canvas)]">
      {/* Header */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TruckIcon className="h-5 w-5 text-[var(--accent-ground)]" />
            <div>
              <h1 className="font-display text-lg font-medium text-[var(--ink-primary)] leading-tight">
                Fleet Management
              </h1>
              <p className="font-tabular text-[11px] text-[var(--ink-secondary)]">
                {activeVehicles.length} active / {fleet.length} total vehicles · {totalActiveCap}u capacity vs {totalDemand}u demand
              </p>
            </div>
          </div>

          <Button
            type="button"
            onClick={openAdd}
            className="h-8 gap-1.5 rounded-md bg-[var(--accent-quantum)] text-white font-mono text-[11px] font-medium px-3 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Vehicle</span>
          </Button>
        </div>

        {activeVehicles.length === 0 ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-[var(--accent-disruption)] bg-[var(--accent-disruption)]/12 px-3 py-2 font-mono text-[11px] font-medium text-[var(--accent-disruption)]"
          >
            <DisruptionIcon className="h-4 w-4 shrink-0" />
            <span>
              All Vehicles in Maintenance (0 Active): Restore at least one vehicle to active service or add a new vehicle to dispatch {totalDemand}u of demand.
            </span>
          </div>
        ) : (
          capacityShortfall > 0 && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-md border border-[var(--accent-disruption)] bg-[var(--accent-disruption)]/12 px-3 py-2 font-mono text-[11px] font-medium text-[var(--accent-disruption)]"
            >
              <DisruptionIcon className="h-4 w-4 shrink-0" />
              <span>
                Capacity Warning: Active fleet capacity ({totalActiveCap}u) is {capacityShortfall}u below total shipment demand ({totalDemand}u). Restore maintenance vehicles or add capacity.
              </span>
            </div>
          )
        )}
      </div>

      {/* Fleet Table */}
      <div className="flex-1 min-h-0 overflow-auto p-4">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-recessed)]/70 dark:bg-[#1746A2]/55 font-mono text-[10px] text-[var(--ink-secondary)]">
                <th className="py-2.5 px-3 font-medium">Vehicle ID &amp; Type</th>
                <th className="py-2.5 px-3 font-medium">Home Hub</th>
                <th className="py-2.5 px-3 font-medium">Load / Cap</th>
                <th className="py-2.5 px-3 font-medium">Remaining</th>
                <th className="py-2.5 px-3 font-medium">Utilization</th>
                <th className="py-2.5 px-3 font-medium">Fuel (km/L)</th>
                <th className="py-2.5 px-3 font-medium">Est. Fuel (₹)</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] text-[12px]">
              {fleet.map((veh) => {
                const isMaint = veh.status === 'maintenance';
                const routeIdx = isMaint ? -1 : activeCursor++;
                const route =
                  routeIdx >= 0 && qRoute ? (qRoute.routes[routeIdx] ?? []) : [];
                const load = route.reduce(
                  (s, nid) => s + (nodes[nid]?.demand ?? 0),
                  0
                );
                let routeDistKm = 0;
                if (!isMaint && route.length > 0 && nodes[0]) {
                  let prev = nodes[0];
                  for (const nid of route) {
                    const nd = nodes[nid];
                    if (!nd) continue;
                    routeDistKm += Math.hypot(prev.x - nd.x, prev.y - nd.y) * 140;
                    prev = nd;
                  }
                  routeDistKm += Math.hypot(prev.x - nodes[0].x, prev.y - nodes[0].y) * 140;
                }
                const unitRate = veh.fuelType.toLowerCase().includes('ev') ? 9.5 : fuelPricePerL;
                const estFuelInr =
                  (routeDistKm / Math.max(0.5, veh.fuelEfficiencyKmPerL)) * unitRate;
                const remaining = veh.maxCapacity - load;
                const utilPct = Math.round(
                  (load / Math.max(1, veh.maxCapacity)) * 100
                );
                const barColor =
                  utilPct > 100
                    ? 'bg-[var(--accent-disruption)]'
                    : utilPct > 85
                      ? 'bg-[var(--accent-warning)]'
                      : 'bg-[var(--accent-ground)]';

                return (
                  <tr key={veh.id} className="hover:bg-[var(--bg-recessed)]/40">
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <TruckIcon
                          className={cn(
                            'h-4 w-4',
                            isMaint
                              ? 'text-[var(--ink-muted)]'
                              : utilPct > 100
                                ? 'text-[var(--accent-disruption)]'
                                : 'text-[var(--accent-ground)]'
                          )}
                        />
                        <div>
                          <div className="font-tabular font-medium text-[var(--ink-primary)]">
                            {veh.id}
                          </div>
                          <div className="text-[10px] text-[var(--ink-muted)]">
                            {veh.type}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--ink-secondary)]">
                      {veh.homeHubLabel}
                    </td>
                    <td className="py-2.5 px-3 font-tabular text-[var(--ink-primary)]">
                      {isMaint ? '—' : `${load}u`} / {veh.maxCapacity}u
                    </td>
                    <td
                      className={cn(
                        'py-2.5 px-3 font-tabular font-medium',
                        isMaint
                          ? 'text-[var(--ink-muted)]'
                          : remaining < 0
                            ? 'text-[var(--accent-disruption)]'
                            : 'text-[var(--accent-ground)]'
                      )}
                    >
                      {isMaint ? '—' : `${remaining}u`}
                    </td>
                    <td className="py-2.5 px-3 min-w-[130px]">
                      <div className="flex items-center gap-2 font-tabular text-[11px]">
                        <div className="flex-1 h-2 rounded-full bg-[var(--bg-recessed)] overflow-hidden">
                          <div
                            className={cn('h-full rounded-full transition-all', barColor)}
                            style={{ width: `${Math.min(100, isMaint ? 0 : utilPct)}%` }}
                          />
                        </div>
                        <span className="w-9 text-right text-[var(--ink-secondary)]">
                          {isMaint ? '0%' : `${utilPct}%`}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-tabular text-[11px] text-[var(--ink-secondary)]">
                      {veh.fuelType} · {veh.fuelEfficiencyKmPerL.toFixed(1)} km/L
                    </td>
                    <td className="py-2.5 px-3 font-tabular text-[11px] font-medium text-[var(--ink-primary)]">
                      {isMaint || routeDistKm === 0 ? '—' : formatINR(estFuelInr)}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleVehicleStatus(veh.id)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-medium border cursor-pointer transition-colors',
                          isMaint
                            ? 'border-[var(--accent-warning)]/60 bg-[var(--accent-warning)]/12 text-[var(--accent-warning)]'
                            : 'border-[var(--accent-ground)]/50 bg-[var(--accent-ground)]/12 text-[var(--accent-ground)]'
                        )}
                      >
                        {isMaint && <Wrench className="h-3 w-3" />}
                        <span>{isMaint ? 'Maintenance' : 'Active'}</span>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(veh)}
                        aria-label={`Edit ${veh.id}`}
                        className="p-1 rounded text-[var(--ink-secondary)] hover:text-[var(--accent-quantum)] hover:bg-[var(--bg-recessed)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Vehicle Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-primary)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-base font-medium">
              {editingVeh ? `Edit ${editingVeh.id}` : 'Add Fleet Vehicle'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            {formError && (
              <div className="rounded border border-[var(--accent-disruption)] bg-[var(--accent-disruption)]/10 px-3 py-2 font-mono text-[11px] text-[var(--accent-disruption)]">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Vehicle ID
                </span>
                <input
                  type="text"
                  value={vId}
                  disabled={Boolean(editingVeh)}
                  onChange={(e) => setVId(e.target.value)}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[12px] disabled:opacity-60"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Vehicle Type
                </span>
                <input
                  type="text"
                  value={vType}
                  onChange={(e) => setVType(e.target.value)}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 text-[12px]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Home Hub
                </span>
                <input
                  type="text"
                  value={vHub}
                  onChange={(e) => setVHub(e.target.value)}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 text-[12px]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Max Capacity (u)
                </span>
                <input
                  type="number"
                  value={vCap}
                  onChange={(e) => setVCap(e.target.value)}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[12px]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Fuel Type
                </span>
                <input
                  type="text"
                  value={vFuelType}
                  onChange={(e) => setVFuelType(e.target.value)}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 text-[12px]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Efficiency (km/L)
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={vEff}
                  onChange={(e) => setVEff(e.target.value)}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[12px]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                className="h-8 font-mono text-[11px] cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="h-8 bg-[var(--accent-quantum)] text-white font-mono text-[11px] cursor-pointer"
              >
                {editingVeh ? 'Save Vehicle' : 'Add Vehicle'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
