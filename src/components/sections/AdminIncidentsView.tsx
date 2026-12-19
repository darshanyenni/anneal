import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, Truck } from 'lucide-react';
import { useSimulationStore } from '@/store/useSimulationStore';
import { cn } from '@/lib/utils';

export function AdminIncidentsView() {
  const {
    incidents,
    resolveIncident,
    disruptions,
    removeDisruption,
    openTruckDrawer,
    setActiveSection,
  } = useSimulationStore();
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');

  const filtered = incidents.filter((inc) =>
    filter === 'open' ? !inc.resolved : filter === 'resolved' ? inc.resolved : true
  );

  const openCount = incidents.filter((i) => !i.resolved).length;

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--ink-primary)]">
            Incidents &amp; Control Tower Alerts
          </h2>
          <p className="font-mono text-[11px] text-[var(--ink-secondary)]">
            Live incident reports submitted from Employee &amp; Driver portals + active chaos zones
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-1 font-mono text-[10.5px]">
          {(['all', 'open', 'resolved'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                'rounded-md px-2.5 py-1 font-semibold capitalize cursor-pointer transition-colors',
                filter === f
                  ? 'bg-[#1E6BFF] text-white'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              )}
            >
              {f}
              {f === 'open' ? ` (${openCount})` : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Active Road / Hub Chaos Zones */}
      {disruptions.length > 0 && (
        <div className="nexus-glass-panel rounded-xl border border-[#EF4444]/40 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold text-[#EF4444]">
              <AlertTriangle className="h-4 w-4" />
              <span>ACTIVE CORRIDOR DISRUPTIONS ({disruptions.length})</span>
            </span>
            <button
              type="button"
              onClick={() => setActiveSection('routing')}
              className="font-mono text-[10.5px] text-[#00D8FF] hover:underline cursor-pointer"
            >
              Inspect on Route Map →
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {disruptions.map((d) => (
              <div
                key={d.id}
                className="inline-flex items-center gap-2 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/12 px-2.5 py-1 font-mono text-[10.5px] text-[#FCA5A5]"
              >
                <span>{d.label}</span>
                <button
                  type="button"
                  onClick={() => removeDisruption(d.id)}
                  className="text-white/75 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Shared Employee + Driver Incidents Feed */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="nexus-glass-panel rounded-xl border p-8 text-center space-y-2">
            <CheckCircle2 className="h-7 w-7 text-[#00E58F] mx-auto" />
            <div className="font-display text-[15px] font-semibold text-[var(--ink-primary)]">
              No matching incidents
            </div>
            <p className="font-mono text-[11px] text-[var(--ink-muted)]">
              Reports submitted via Employee Portal or Driver Portal appear here in real time.
            </p>
          </div>
        ) : (
          filtered.map((inc) => {
            const ts = new Date(inc.timestamp).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: false,
            });
            return (
              <div
                key={inc.id}
                className={cn(
                  'nexus-glass-panel rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                  inc.resolved
                    ? 'border-[#00E58F]/30 opacity-80'
                    : 'border-[#FF8C1A]/45'
                )}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <ShieldAlert
                      className={cn(
                        'h-4 w-4 shrink-0',
                        inc.resolved ? 'text-[#00E58F]' : 'text-[#FF8C1A]'
                      )}
                    />
                    <span className="font-bold text-[var(--ink-primary)]">{inc.id}</span>
                    <span className="rounded-full border border-[#00D8FF]/40 bg-[#1E6BFF]/15 px-2 py-0.5 text-[10px] font-semibold text-[#00D8FF]">
                      {inc.truckId}
                    </span>
                    <span className="rounded-full border border-[#FF8C1A]/40 bg-[#FF8C1A]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FF8C1A]">
                      {inc.category} · {inc.severity}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-[var(--ink-muted)]">
                      <Clock className="h-3 w-3" />
                      {ts}
                    </span>
                  </div>
                  <div className="font-mono text-[12px] text-[var(--ink-primary)]">
                    {inc.description}
                  </div>
                  <div className="font-mono text-[10px] text-[var(--ink-muted)]">
                    Reported by: {inc.reportedBy}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openTruckDrawer(inc.truckId)}
                    className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[10.5px] font-medium text-[#00D8FF] hover:border-[#00D8FF] cursor-pointer"
                  >
                    <Truck className="h-3.5 w-3.5" />
                    <span>Inspect {inc.truckId}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveIncident(inc.id)}
                    className={cn(
                      'h-8 rounded-lg border px-3 font-mono text-[10.5px] font-semibold cursor-pointer',
                      inc.resolved
                        ? 'border-[#00E58F]/45 bg-[#00E58F]/15 text-[#00E58F]'
                        : 'border-[#1E6BFF]/50 bg-[#1E6BFF] text-white hover:bg-[#1557D6]'
                    )}
                  >
                    {inc.resolved ? 'Resolved' : 'Mark Resolved'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
