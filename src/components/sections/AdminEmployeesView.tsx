import { CalendarClock, CheckCircle2, Truck, UserCheck } from 'lucide-react';
import { getTruckStatusPalette } from '@/components/icons/Truck3DVisual';
import { useSimulationStore } from '@/store/useSimulationStore';
import { cn } from '@/lib/utils';

export function AdminEmployeesView() {
  const { fleet, truckLocations, scenario, openTruckDrawer } = useSimulationStore();

  const onRouteCount = Object.values(truckLocations).filter(
    (t) => t.status === 'En Route'
  ).length;

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold text-[var(--ink-primary)]">
          Employee &amp; Shift Summary
        </h2>
        <p className="font-mono text-[11px] text-[var(--ink-secondary)]">
          Active dispatch roster &amp; driver shift assignments across {scenario.region}
        </p>
      </div>

      {/* Dispatch Coordinator Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="nexus-glass-panel rounded-xl border p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-mono text-[10px] text-[#00D8FF] uppercase">
              Shift Coordinator
            </div>
            <div className="font-display text-[16px] font-bold text-[var(--ink-primary)]">
              Darshan Yenni
            </div>
            <div className="font-mono text-[10.5px] text-[var(--ink-muted)]">
              08:00 – 20:00 IST · Visakhapatnam Core
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#00E58F]/45 bg-[#00E58F]/15 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#00E58F]">
            <CheckCircle2 className="h-3 w-3" />
            Active
          </span>
        </div>

        <div className="nexus-glass-panel rounded-xl border p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-mono text-[10px] text-[#60A5FA] uppercase">
              Drivers On Duty
            </div>
            <div className="font-tabular text-2xl font-bold text-[var(--ink-primary)]">
              {fleet.filter((f) => f.status === 'active').length} / {fleet.length}
            </div>
            <div className="font-mono text-[10.5px] text-[var(--ink-muted)]">
              {onRouteCount} beacons actively on route
            </div>
          </div>
          <UserCheck className="h-6 w-6 text-[#00D8FF]" />
        </div>

        <div className="nexus-glass-panel rounded-xl border p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-mono text-[10px] text-[#C4B5FD] uppercase">
              Shift Window
            </div>
            <div className="font-display text-[16px] font-bold text-[var(--ink-primary)]">
              Day Wave A
            </div>
            <div className="font-mono text-[10.5px] text-[var(--ink-muted)]">
              100% GPS telemetry check-in
            </div>
          </div>
          <CalendarClock className="h-6 w-6 text-[#A78BFA]" />
        </div>
      </div>

      {/* Driver Shift Assignments Table */}
      <div className="nexus-glass-panel rounded-xl border overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)] font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
          Driver &amp; Vehicle Shift Assignments (Click row to inspect 3D truck details)
        </div>
        <div className="divide-y divide-[var(--border-hairline)]">
          {fleet.map((veh, idx) => {
            const truckKey = `T${idx + 1}`;
            const loc = truckLocations[truckKey];
            const st = loc?.status ?? 'At Depot';
            const pal = getTruckStatusPalette(st);
            return (
              <button
                key={veh.id}
                type="button"
                onClick={() => openTruckDrawer(truckKey)}
                className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-[var(--bg-recessed)]/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Truck className="h-4 w-4 text-[#00D8FF] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-mono text-[11.5px] font-semibold text-[var(--ink-primary)]">
                      Driver #{String(idx + 1).padStart(2, '0')} · {truckKey} ({veh.id})
                    </div>
                    <div className="font-mono text-[10px] text-[var(--ink-muted)] truncate">
                      {veh.type} · Beacon: {loc?.locationLabel ?? 'VIZAG-AP CORE'}
                    </div>
                  </div>
                </div>
                <span
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 font-mono text-[9.5px] font-semibold shrink-0',
                    pal.pillClass
                  )}
                >
                  {pal.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
