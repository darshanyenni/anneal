import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { ParcelIcon } from '@/components/icons/LogisticsIcons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { worldToLatLng } from '@/engine/geoProjection';
import { annealWorkerClient } from '@/engine/workerClient';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { ScenarioNode, WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

type PriorityFilter = 'all' | '1' | '2' | '3';
type StatusFilter = 'all' | 'scheduled' | 'pending';

const PRIORITY_LABEL: Record<number, { text: string; cls: string }> = {
  3: { text: 'Critical', cls: 'text-[var(--accent-disruption)] border-[var(--accent-disruption)]/50' },
  2: { text: 'High', cls: 'text-[var(--accent-warning)] border-[var(--accent-warning)]/50' },
  1: { text: 'Normal', cls: 'text-[var(--ink-secondary)] border-[var(--border-hairline)]' },
};

export function ShipmentsManagementView() {
  const {
    scenario,
    status,
    addShipment,
    updateShipment,
    deleteShipment,
    resetToDemoDataset,
  } = useSimulationStore();

  const [snapshot, setSnapshot] = useState<WorkerSnapshot | null>(() =>
    annealWorkerClient.getLatestSnapshot()
  );

  useEffect(() => {
    return annealWorkerClient.subscribe((s) => setSnapshot(s));
  }, []);

  const [query, setQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [assignmentFilter, setAssignmentFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'id' | 'demand' | 'priority'>('id');

  const [formOpen, setFormOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<ScenarioNode | null>(null);
  const [formLabel, setFormLabel] = useState('');
  const [formX, setFormX] = useState('0.50');
  const [formY, setFormY] = useState('0.50');
  const [formDemand, setFormDemand] = useState('12');
  const [formPriority, setFormPriority] = useState<'1' | '2' | '3'>('2');
  const [formWinStart, setFormWinStart] = useState('8');
  const [formWinEnd, setFormWinEnd] = useState('16');
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<ScenarioNode | null>(null);
  const [detailNode, setDetailNode] = useState<ScenarioNode | null>(null);

  const nodes = snapshot?.graph?.nodes ?? [];
  const qRoute =
    snapshot?.quantumSolution.kind === 'routing' ? snapshot.quantumSolution : null;
  const qHub =
    snapshot?.quantumSolution.kind === 'warehouse' ? snapshot.quantumSolution : null;

  const nodeAssignmentMap = useMemo(() => {
    const map = new Map<number, { truck?: string; hub?: string }>();
    if (qRoute) {
      qRoute.routes.forEach((r, rIdx) => {
        r.forEach((nid) => {
          map.set(nid, { truck: `TRUCK-${String(rIdx + 1).padStart(2, '0')}` });
        });
      });
    }
    if (qHub) {
      qHub.assignments.forEach((hId, nid) => {
        const prev = map.get(nid) ?? {};
        map.set(nid, { ...prev, hub: `HUB-${String(hId + 1).padStart(2, '0')}` });
      });
    }
    return map;
  }, [qRoute, qHub]);

  const assignmentOptions = useMemo(() => {
    const vals = new Set<string>();
    for (const v of nodeAssignmentMap.values()) {
      if (v.truck) vals.add(v.truck);
      if (v.hub) vals.add(v.hub);
    }
    return Array.from(vals).sort();
  }, [nodeAssignmentMap]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nodes
      .slice(1)
      .filter((nd) => {
        if (q) {
          const idMatch = `#${nd.id}`.includes(q) || String(nd.id) === q;
          const labelMatch = nd.label.toLowerCase().includes(q);
          if (!idMatch && !labelMatch) return false;
        }
        if (priorityFilter !== 'all' && String(nd.priority) !== priorityFilter) {
          return false;
        }
        const isSched = status === 'converged';
        if (statusFilter === 'scheduled' && !isSched) return false;
        if (statusFilter === 'pending' && isSched) return false;
        if (assignmentFilter !== 'all') {
          const a = nodeAssignmentMap.get(nd.id);
          if (a?.truck !== assignmentFilter && a?.hub !== assignmentFilter) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'demand') return b.demand - a.demand;
        if (sortBy === 'priority') return b.priority - a.priority;
        return a.id - b.id;
      });
  }, [nodes, query, priorityFilter, statusFilter, assignmentFilter, nodeAssignmentMap, sortBy, status]);

  const openAdd = () => {
    setEditingNode(null);
    setFormLabel('');
    setFormX('0.50');
    setFormY('0.50');
    setFormDemand('12');
    setFormPriority('2');
    setFormWinStart('8');
    setFormWinEnd('16');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (nd: ScenarioNode) => {
    setEditingNode(nd);
    setFormLabel(nd.label);
    setFormX(nd.x.toFixed(2));
    setFormY(nd.y.toFixed(2));
    setFormDemand(String(nd.demand));
    setFormPriority(String(nd.priority) as '1' | '2' | '3');
    setFormWinStart(String(nd.windowStart));
    setFormWinEnd(String(nd.windowEnd));
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const label = formLabel.trim();
    const x = Number(formX);
    const y = Number(formY);
    const demand = Number(formDemand);
    const wStart = Number(formWinStart);
    const wEnd = Number(formWinEnd);

    if (!label) {
      setFormError('Customer / destination name is required.');
      return;
    }
    if (!Number.isFinite(demand) || demand <= 0) {
      setFormError('Demand must be a positive number.');
      return;
    }
    if (!Number.isFinite(x) || x < 0.05 || x > 0.95 || !Number.isFinite(y) || y < 0.05 || y > 0.95) {
      setFormError('Normalized coordinates X and Y must be between 0.05 and 0.95.');
      return;
    }
    if (!Number.isFinite(wStart) || !Number.isFinite(wEnd) || wStart < 0 || wEnd > 24 || wStart >= wEnd) {
      setFormError('Delivery window must be valid hours (0–24, start < end).');
      return;
    }

    const payload = {
      label,
      x,
      y,
      demand,
      priority: Number(formPriority) as 1 | 2 | 3,
      windowStart: wStart,
      windowEnd: wEnd,
    };

    if (editingNode) {
      updateShipment(editingNode.id, payload);
    } else {
      addShipment(payload);
    }
    setFormOpen(false);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-canvas)] relative">
      {/* Header & Filters */}
      <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ParcelIcon className="h-5 w-5 text-[var(--accent-quantum)]" />
            <div>
              <h1 className="font-display text-lg font-medium text-[var(--ink-primary)] leading-tight">
                Shipment Management
              </h1>
              <p className="font-tabular text-[11px] text-[var(--ink-secondary)]">
                {rows.length} of {Math.max(0, nodes.length - 1)} active delivery stops · edits re-solve automatically
              </p>
            </div>
          </div>

          <Button
            type="button"
            onClick={openAdd}
            className="h-8 gap-1.5 rounded-md bg-[var(--accent-quantum)] text-white font-mono text-[11px] font-medium px-3 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Shipment</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID or destination"
              className="w-full h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] pl-8 pr-3 text-[12px] text-[var(--ink-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-quantum)]"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as PriorityFilter)}
            aria-label="Filter by Priority"
            className="h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)]"
          >
            <option value="all">All Priorities</option>
            <option value="3">Critical (P3)</option>
            <option value="2">High (P2)</option>
            <option value="1">Normal (P1)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filter by Status"
            className="h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)]"
          >
            <option value="all">All Statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="pending">Pending</option>
          </select>

          <select
            value={assignmentFilter}
            onChange={(e) => setAssignmentFilter(e.target.value)}
            aria-label="Filter by Assigned Unit"
            className="h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)]"
          >
            <option value="all">All Units</option>
            {assignmentOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'id' | 'demand' | 'priority')}
            aria-label="Sort Shipments"
            className="h-8 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[11px] text-[var(--ink-primary)]"
          >
            <option value="id">Sort: ID</option>
            <option value="demand">Sort: Demand</option>
            <option value="priority">Sort: Priority</option>
          </select>
        </div>
      </div>

      {/* Operational Table */}
      <div className="flex-1 min-h-0 overflow-auto p-4">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-recessed)]/60 font-mono text-[10px] text-[var(--ink-secondary)]">
                <th className="py-2.5 px-3 font-medium">Shipment ID</th>
                <th className="py-2.5 px-3 font-medium">Destination &amp; Coords</th>
                <th className="py-2.5 px-3 font-medium">Demand</th>
                <th className="py-2.5 px-3 font-medium">Priority</th>
                <th className="py-2.5 px-3 font-medium">Window</th>
                <th className="py-2.5 px-3 font-medium">Assignment</th>
                <th className="py-2.5 px-3 font-medium">Status</th>
                <th className="py-2.5 px-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] text-[12px]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center">
                    <div className="max-w-sm mx-auto space-y-2.5">
                      <ParcelIcon className="h-6 w-6 text-[var(--ink-muted)] mx-auto" />
                      <div className="font-display text-sm font-medium text-[var(--ink-primary)]">
                        {nodes.length <= 1
                          ? 'No active shipments in dataset'
                          : 'No shipments match current filters'}
                      </div>
                      <p className="text-[12px] text-[var(--ink-secondary)]">
                        {nodes.length <= 1
                          ? 'Add a new shipment or restore the built-in demo dataset to run optimization.'
                          : 'Try clearing your search query or filter selections.'}
                      </p>
                      <div className="flex items-center justify-center gap-2 pt-1">
                        {nodes.length <= 1 ? (
                          <>
                            <Button
                              type="button"
                              onClick={openAdd}
                              className="h-8 bg-[var(--accent-quantum)] text-white font-mono text-[11px] cursor-pointer"
                            >
                              Add Shipment
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={resetToDemoDataset}
                              className="h-8 font-mono text-[11px] border-[var(--border-hairline)] cursor-pointer"
                            >
                              Reset to Demo Dataset
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setQuery('');
                              setPriorityFilter('all');
                              setStatusFilter('all');
                              setAssignmentFilter('all');
                            }}
                            className="h-8 font-mono text-[11px] border-[var(--border-hairline)] cursor-pointer"
                          >
                            Clear Filters
                          </Button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                rows.slice(0, 120).map((nd) => {
                const pri = PRIORITY_LABEL[nd.priority] ?? PRIORITY_LABEL[1];
                const assign = nodeAssignmentMap.get(nd.id);
                const [lat, lng] = worldToLatLng(
                  nd.x,
                  nd.y,
                  scenario.id,
                  snapshot?.graph?.geoBounds
                );
                const isSched = status === 'converged';

                return (
                  <tr
                    key={nd.id}
                    onClick={() => setDetailNode(nd)}
                    className="hover:bg-[var(--bg-recessed)]/45 cursor-pointer transition-colors"
                  >
                    <td className="py-2 px-3 font-tabular font-medium text-[var(--ink-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <ParcelIcon className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                        <span>SHP-{String(nd.id).padStart(3, '0')}</span>
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <div className="font-medium text-[var(--ink-primary)]">{nd.label}</div>
                      <div className="font-tabular text-[10px] text-[var(--ink-muted)]">
                        {lat.toFixed(3)}°, {lng.toFixed(3)}°
                      </div>
                    </td>
                    <td className="py-2 px-3 font-tabular text-[var(--ink-primary)]">
                      {nd.demand}u
                    </td>
                    <td className="py-2 px-3">
                      <Badge variant="outline" className={cn('font-mono text-[10px]', pri.cls)}>
                        {pri.text}
                      </Badge>
                    </td>
                    <td className="py-2 px-3 font-tabular text-[var(--ink-secondary)]">
                      {String(nd.windowStart).padStart(2, '0')}h–{String(nd.windowEnd).padStart(2, '0')}h
                    </td>
                    <td className="py-2 px-3 font-tabular text-[var(--ink-secondary)]">
                      {assign?.truck ?? assign?.hub ?? 'Unassigned'}
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className={cn(
                          'inline-flex rounded px-1.5 py-0.5 font-mono text-[10px]',
                          isSched
                            ? 'bg-[var(--accent-ground)]/15 text-[var(--accent-ground)]'
                            : 'bg-[var(--bg-recessed)] text-[var(--ink-secondary)]'
                        )}
                      >
                        {isSched ? 'Scheduled' : 'Pending'}
                      </span>
                    </td>
                    <td
                      className="py-2 px-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(nd)}
                          aria-label={`Edit ${nd.label}`}
                          className="p-1 rounded text-[var(--ink-secondary)] hover:text-[var(--accent-quantum)] hover:bg-[var(--bg-recessed)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(nd)}
                          aria-label={`Delete ${nd.label}`}
                          className="p-1 rounded text-[var(--ink-secondary)] hover:text-[var(--accent-disruption)] hover:bg-[var(--bg-recessed)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Row Detail Drawer */}
      {detailNode && (
        <div className="absolute top-0 right-0 bottom-0 w-[300px] z-30 border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xl flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-start justify-between border-b border-[var(--border-hairline)] pb-3">
              <div>
                <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                  SHP-{String(detailNode.id).padStart(3, '0')}
                </div>
                <div className="font-display text-base font-medium text-[var(--ink-primary)]">
                  {detailNode.label}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailNode(null)}
                className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 font-tabular text-[12px]">
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">Demand Load</span>
                <span className="font-medium">{detailNode.demand}u</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">Priority</span>
                <span className="font-medium">{PRIORITY_LABEL[detailNode.priority]?.text}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">Time Window</span>
                <span className="font-medium">
                  {detailNode.windowStart}:00 – {detailNode.windowEnd}:00
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">Normalized Pos</span>
                <span className="font-medium">
                  ({detailNode.x.toFixed(2)}, {detailNode.y.toFixed(2)})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-secondary)]">Assigned Unit</span>
                <span className="font-medium">
                  {nodeAssignmentMap.get(detailNode.id)?.truck ??
                    nodeAssignmentMap.get(detailNode.id)?.hub ??
                    'Unassigned'}
                </span>
              </div>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              openEdit(detailNode);
              setDetailNode(null);
            }}
            className="w-full font-mono text-[11px] border-[var(--border-hairline)] cursor-pointer"
          >
            Edit Shipment
          </Button>
        </div>
      )}

      {/* Add / Edit Shipment Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-primary)] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-base font-medium">
              {editingNode ? `Edit Shipment #${editingNode.id}` : 'Add New Shipment'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            {formError && (
              <div className="rounded border border-[var(--accent-disruption)] bg-[var(--accent-disruption)]/10 px-3 py-2 font-mono text-[11px] text-[var(--accent-disruption)]">
                {formError}
              </div>
            )}
            <label className="block space-y-1">
              <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                Customer / Destination Name
              </span>
              <input
                type="text"
                value={formLabel}
                onChange={(e) => setFormLabel(e.target.value)}
                placeholder="e.g. PUNE-MIDC-42"
                className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 text-[12px]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Norm. X (0.05–0.95)
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={formX}
                  onChange={(e) => setFormX(e.target.value)}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[12px]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Norm. Y (0.05–0.95)
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={formY}
                  onChange={(e) => setFormY(e.target.value)}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[12px]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Demand (units)
                </span>
                <input
                  type="number"
                  value={formDemand}
                  onChange={(e) => setFormDemand(e.target.value)}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[12px]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Priority
                </span>
                <select
                  value={formPriority}
                  onChange={(e) => setFormPriority(e.target.value as '1' | '2' | '3')}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 text-[12px]"
                >
                  <option value="3">Critical</option>
                  <option value="2">High</option>
                  <option value="1">Normal</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Window Start (0–23h)
                </span>
                <input
                  type="number"
                  value={formWinStart}
                  onChange={(e) => setFormWinStart(e.target.value)}
                  className="w-full h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[12px]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                  Window End (1–24h)
                </span>
                <input
                  type="number"
                  value={formWinEnd}
                  onChange={(e) => setFormWinEnd(e.target.value)}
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
                {editingNode ? 'Save Changes' : 'Add Shipment'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-primary)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-base font-medium">
              Delete Shipment
            </DialogTitle>
          </DialogHeader>
          <p className="text-[13px] text-[var(--ink-secondary)]">
            Remove <strong>{deleteTarget?.label}</strong> from the active optimization dataset? Routes will be recalculated.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              className="h-8 font-mono text-[11px] cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (deleteTarget) deleteShipment(deleteTarget.id);
                setDeleteTarget(null);
              }}
              className="h-8 bg-[var(--accent-disruption)] text-white font-mono text-[11px] cursor-pointer"
            >
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
