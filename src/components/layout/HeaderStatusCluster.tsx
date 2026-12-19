import { useEffect, useRef, useState } from 'react';
import { Bell, Clock, ShieldCheck } from 'lucide-react';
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
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, [bellOpen]);

  const delayedCount = Object.values(truckLocations).filter(
    (t) => t.status === 'Delayed'
  ).length;
  const openIncidents = incidents.filter((i) => !i.resolved);
  const conflictCount = lastSchedulingSummary?.dockConflicts ?? 0;
  const alertCount =
    disruptions.length +
    delayedCount +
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
      <div ref={bellRef} className="relative">
        <button
          type="button"
          onClick={() => setBellOpen((v) => !v)}
          aria-label="Operational Notifications"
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
          <div className="absolute right-0 top-10 z-50 w-72 rounded-xl border border-[var(--border-hairline)] bg-[var(--popover)] p-3 shadow-2xl backdrop-blur-xl space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-1.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#00D8FF]">
                Control Tower Feed
              </span>
              <span className="font-tabular text-[10px] text-[var(--ink-muted)]">
                {alertCount} active alerts
              </span>
            </div>

            <div className="space-y-1.5 font-mono text-[11px]">
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/80 px-2.5 py-2">
                <div className="text-[var(--ink-primary)] font-medium">
                  Fleet Telemetry: {isLive ? 'Running (60fps)' : 'Paused / Standby'}
                </div>
                <div className="text-[10px] text-[var(--ink-muted)] mt-0.5">
                  VIZAG-AP CORE corridor synced
                </div>
              </div>

              {delayedCount > 0 && (
                <div className="rounded-lg border border-[#FF8C1A]/40 bg-[#FF8C1A]/10 px-2.5 py-2 text-[#FF8C1A]">
                  {delayedCount} truck(s) flagged Delayed in live GPS feed
                </div>
              )}

              {disruptions.length > 0 && (
                <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-2.5 py-2 text-[#EF4444]">
                  {disruptions.length} active road/hub disruption zone(s)
                </div>
              )}

              {openIncidents.slice(0, 2).map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-lg border border-[#FF8C1A]/45 bg-[#FF8C1A]/12 px-2.5 py-2 text-[#FF8C1A]"
                >
                  <div className="font-semibold">
                    {inc.id} · {inc.truckId} ({inc.category})
                  </div>
                  <div className="text-[10px] text-[var(--ink-primary)] truncate">
                    {inc.description}
                  </div>
                </div>
              ))}

              {alertCount === 0 && (
                <div className="rounded-lg border border-[#00E58F]/35 bg-[#00E58F]/10 px-2.5 py-2 text-[#00E58F]">
                  All routes &amp; loading bays nominal (0 conflicts)
                </div>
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
