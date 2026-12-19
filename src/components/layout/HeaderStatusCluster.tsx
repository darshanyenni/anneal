import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Clock,
  Navigation,
  ShieldAlert,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import SwitchButton from '@/components/kokonutui/switch-button';
import { useTheme } from '@/hooks/useTheme';
import { useSimulationStore } from '@/store/useSimulationStore';
import { cn } from '@/lib/utils';

interface HeaderStatusClusterProps {
  compact?: boolean;
}

export function HeaderStatusCluster({ compact = false }: HeaderStatusClusterProps) {
  const { theme, setTheme } = useTheme();
  const {
    status,
    fleetPlaying,
    disruptions,
    lastSchedulingSummary,
    truckLocations,
    incidents,
    activePortal,
    enterPortal,
    setAdminTab,
    setEmployeeTab,
    openTruckDrawer,
  } = useSimulationStore();
  const [now, setNow] = useState(() => new Date());
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!bellOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBellOpen(false);
    };
    window.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [bellOpen]);

  const delayedTrucks = Object.values(truckLocations).filter(
    (t) => t.status === 'Delayed'
  );
  const openIncidents = incidents.filter((i) => !i.resolved);
  const conflictCount = lastSchedulingSummary?.dockConflicts ?? 0;
  const alertCount =
    disruptions.length +
    delayedTrucks.length +
    openIncidents.length +
    (conflictCount > 0 ? 1 : 0);

  const dateLabel = now.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
  const timeLabel = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const isLive = status === 'annealing' || fleetPlaying;

  const handleOpenFleet = () => {
    setBellOpen(false);
    enterPortal(activePortal, { domain: 'routing', section: 'routing' });
  };

  const handleOpenDelayedTruck = (truckId: string) => {
    setBellOpen(false);
    if (activePortal === 'driver') {
      enterPortal('employee', { section: 'overview' });
    }
    openTruckDrawer(truckId);
  };

  const handleOpenDisruptions = () => {
    setBellOpen(false);
    enterPortal('admin', { domain: 'routing', section: 'routing' });
  };

  const handleOpenDockConflicts = () => {
    setBellOpen(false);
    enterPortal('admin', { domain: 'scheduling', section: 'scheduling' });
  };

  const handleOpenIncident = (truckId: string) => {
    setBellOpen(false);
    if (activePortal === 'employee') {
      enterPortal('employee', { section: 'overview' });
      setEmployeeTab('messages');
    } else {
      enterPortal('admin', { section: 'overview' });
      setAdminTab('incidents');
    }
    openTruckDrawer(truckId);
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {/* Live Date & Time Pill */}
      {!compact && (
        <div className="hidden xl:inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-tabular text-[11px] text-[var(--ink-secondary)]">
          <Clock className="h-3.5 w-3.5 text-[#00D8FF]" />
          <span>{dateLabel}</span>
          <span className="text-[var(--ink-muted)]">·</span>
          <span className="font-semibold text-[var(--ink-primary)]">{timeLabel}</span>
        </div>
      )}

      {/* Subtle Telemetry Status Indicator */}
      <div
        className="hidden sm:inline-flex items-center gap-1.5 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 font-mono text-[10px] font-semibold tracking-[0.04em]"
        title="Optimization Engine Telemetry Status"
      >
        <span
          className={cn(
            'h-2 w-2 rounded-full',
            isLive
              ? 'bg-[#00E58F] shadow-[0_0_8px_#00E58F]'
              : 'bg-[#FF8C1A]'
          )}
        />
        <ShieldCheck className="h-3.5 w-3.5 text-[#00D8FF]" />
        <span className="text-[var(--ink-primary)]">
          {isLive ? 'LIVE SIM' : 'STANDBY'}
        </span>
      </div>

      {/* Notification Bell Popover */}
      <div ref={bellRef} className="relative z-[1350]">
        <button
          type="button"
          onClick={() => setBellOpen((v) => !v)}
          aria-label="Operational Notifications"
          aria-expanded={bellOpen}
          title="Operational Notifications"
          className="relative inline-flex items-center justify-center h-8 w-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)] hover:border-[#00D8FF] transition-colors cursor-pointer"
        >
          <Bell className="h-3.5 w-3.5 text-[#00D8FF]" />
          {alertCount > 0 && (
            <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF8C1A] px-1 font-mono text-[9px] font-bold text-[#04081A]">
              {alertCount}
            </span>
          )}
        </button>

        {bellOpen && (
          <div
            role="menu"
            aria-label="Control Tower Feed"
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute right-0 top-10 z-[1360] w-80 rounded-xl border border-[#00D8FF]/35 bg-[#0B1434] p-3 shadow-[0_20px_45px_rgba(2,6,23,0.9)] backdrop-blur-xl space-y-2"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-1.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#00D8FF]">
                Control Tower Feed
              </span>
              <span className="font-tabular text-[10px] text-[var(--ink-muted)]">
                {alertCount} active alerts
              </span>
            </div>

            <div className="space-y-1.5 font-mono text-[11px] max-h-[320px] overflow-y-auto">
              <button
                type="button"
                onClick={handleOpenFleet}
                className="w-full text-left rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/85 hover:border-[#00D8FF] px-2.5 py-2 transition-colors cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[var(--ink-primary)] font-medium">
                    <Navigation className="h-3 w-3 text-[#00D8FF] shrink-0" />
                    <span className="truncate">
                      Fleet Telemetry: {isLive ? 'Running (60fps)' : 'Paused / Standby'}
                    </span>
                  </div>
                  <div className="text-[10px] text-[var(--ink-muted)] mt-0.5">
                    Open 01 Route Planner (VIZAG-AP)
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-[#00D8FF] shrink-0" />
              </button>

              {delayedTrucks.map((dt) => (
                <button
                  key={dt.truckId}
                  type="button"
                  onClick={() => handleOpenDelayedTruck(dt.truckId)}
                  className="w-full text-left rounded-lg border border-[#FF8C1A]/45 bg-[#FF8C1A]/12 hover:bg-[#FF8C1A]/20 px-2.5 py-2 text-[#FF8C1A] transition-colors cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <Truck className="h-3 w-3 shrink-0" />
                      <span>{dt.truckId} Delayed</span>
                    </div>
                    <div className="text-[10px] text-[var(--ink-primary)] truncate">
                      {dt.locationLabel} · Inspect 3D Details
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))}

              {disruptions.length > 0 && (
                <button
                  type="button"
                  onClick={handleOpenDisruptions}
                  className="w-full text-left rounded-lg border border-[#EF4444]/45 bg-[#EF4444]/12 hover:bg-[#EF4444]/20 px-2.5 py-2 text-[#EF4444] transition-colors cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span>{disruptions.length} Road/Hub Disruption(s)</span>
                    </div>
                    <div className="text-[10px] text-[var(--ink-primary)]">
                      Inspect &amp; reroute on Route Planner
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              )}

              {conflictCount > 0 && (
                <button
                  type="button"
                  onClick={handleOpenDockConflicts}
                  className="w-full text-left rounded-lg border border-[#FF8C1A]/45 bg-[#FF8C1A]/12 hover:bg-[#FF8C1A]/20 px-2.5 py-2 text-[#FF8C1A] transition-colors cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold">
                      {conflictCount} Dock Bay Conflict(s)
                    </div>
                    <div className="text-[10px] text-[var(--ink-primary)]">
                      Open 03 Dock Schedule to resolve
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              )}

              {openIncidents.slice(0, 3).map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => handleOpenIncident(inc.truckId)}
                  className="w-full text-left rounded-lg border border-[#FF8C1A]/45 bg-[#FF8C1A]/14 hover:bg-[#FF8C1A]/24 px-2.5 py-2 text-[#FF8C1A] transition-colors cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <ShieldAlert className="h-3 w-3 shrink-0" />
                      <span>
                        {inc.id} · {inc.truckId} ({inc.category})
                      </span>
                    </div>
                    <div className="text-[10px] text-[var(--ink-primary)] truncate">
                      {inc.description}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))}

              {alertCount === 0 && (
                <button
                  type="button"
                  onClick={handleOpenFleet}
                  className="w-full text-left rounded-lg border border-[#00E58F]/35 bg-[#00E58F]/10 hover:bg-[#00E58F]/20 px-2.5 py-2 text-[#00E58F] transition-colors cursor-pointer flex items-center justify-between gap-2"
                >
                  <span>All routes &amp; loading bays nominal (0 conflicts)</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Theme Switch */}
      <SwitchButton
        size="sm"
        showLabel={false}
        reveal={false}
        theme={theme}
        onThemeChange={setTheme}
        className="h-8 w-8 rounded-lg border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)] hover:border-[#00D8FF] dark:border-[var(--border-hairline)] dark:bg-[var(--bg-recessed)] dark:text-[var(--ink-primary)]"
      />
    </div>
  );
}
