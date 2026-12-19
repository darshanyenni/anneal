import { memo } from 'react';
import { Navigation } from 'lucide-react';
import { getTruckStatusPalette } from '@/components/icons/Truck3DVisual';
import type { TruckLiveStatus } from '@/types/simulation';
import { cn } from '@/lib/utils';

export function headingToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

interface EmployeeTruckCardProps {
  truckKey: string;
  vehicleId: string;
  vehicleType: string;
  status: TruckLiveStatus;
  locationLabel: string;
  headingDeg: number;
  usedUnits: number;
  maxCapacity: number;
  totalStops: number;
  currentStopIndex: number; // 0-based
  onClick: () => void;
}

export const EmployeeTruckCard = memo(function EmployeeTruckCard({
  truckKey,
  vehicleId,
  vehicleType,
  status,
  locationLabel,
  headingDeg,
  usedUnits,
  maxCapacity,
  totalStops,
  currentStopIndex,
  onClick,
}: EmployeeTruckCardProps) {
  const palette = getTruckStatusPalette(status);
  const cap = Math.max(1, maxCapacity);
  const usedPct = Math.min(100, Math.round((usedUnits / cap) * 100));
  const unitsLeft = cap - usedUnits;
  const ringR = 17;
  const ringCirc = 2 * Math.PI * ringR;
  const ringDash = Math.round((usedPct / 100) * ringCirc);
  const cardinal = headingToCardinal(headingDeg);

  const safeStopNum =
    totalStops > 0 ? Math.min(totalStops, currentStopIndex + 1) : 0;
  const placesLeft = Math.max(0, totalStops - safeStopNum);
  const dotCount = Math.min(5, Math.max(0, totalStops));

  return (
    <button
      type="button"
      onClick={onClick}
      className="nexus-glass-card-3d w-full rounded-xl border p-3.5 text-left flex flex-col justify-between gap-3 cursor-pointer"
    >
      {/* Top Row: ID + Status Pill */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-display text-[14px] font-bold text-[var(--ink-primary)] truncate">
            {truckKey} · {vehicleId}
          </div>
          <div className="font-mono text-[10px] text-[var(--ink-muted)] truncate">
            {vehicleType}
          </div>
        </div>
        <span
          className={cn(
            'rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold shrink-0',
            palette.pillClass
          )}
        >
          {palette.label}
        </span>
      </div>

      {/* Middle Row: Small Circular Capacity Ring + Small Circular Direction Indicator */}
      <div className="flex items-center justify-between gap-2.5">
        {/* Small Circular Capacity Ring */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative h-11 w-11 shrink-0 flex items-center justify-center">
            <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
              <circle
                cx="22"
                cy="22"
                r={ringR}
                fill="none"
                stroke="rgba(148,163,184,0.22)"
                strokeWidth="4"
              />
              <circle
                cx="22"
                cy="22"
                r={ringR}
                fill="none"
                stroke={unitsLeft < 0 ? '#EF4444' : '#00E58F'}
                strokeWidth="4"
                strokeDasharray={`${ringDash} ${ringCirc}`}
                strokeLinecap="round"
                transform="rotate(-90 22 22)"
              />
            </svg>
            <span className="absolute font-tabular text-[9.5px] font-bold text-[var(--ink-primary)]">
              {usedPct}%
            </span>
          </div>
          <div className="min-w-0">
            <div className="font-mono text-[9.5px] text-[var(--ink-muted)]">Capacity</div>
            <div
              className={cn(
                'font-tabular text-[11px] font-semibold',
                unitsLeft < 0 ? 'text-[#EF4444]' : 'text-[#00E58F]'
              )}
            >
              {unitsLeft < 0 ? `${Math.abs(unitsLeft)}u over` : `${unitsLeft}u left`}
            </div>
          </div>
        </div>

        {/* Small Circular Direction Indicator + Landmark */}
        <div className="flex items-center gap-2 min-w-0 justify-end">
          <div className="min-w-0 text-right">
            <div className="font-mono text-[9.5px] text-[#00D8FF] font-semibold">
              Heading {cardinal}
            </div>
            <div className="font-mono text-[10px] text-[var(--ink-primary)] truncate max-w-[105px]">
              {locationLabel}
            </div>
          </div>
          <div
            className="h-9 w-9 rounded-full border border-[#00D8FF]/45 bg-[#04081A]/80 flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(0,216,255,0.2)]"
            title={`Heading ${Math.round(headingDeg)}° (${cardinal})`}
          >
            <Navigation
              className="h-3.5 w-3.5 text-[#00D8FF]"
              style={{ transform: `rotate(${Math.round(headingDeg - 45)}deg)` }}
            />
          </div>
        </div>
      </div>

      {/* Bottom Row: Numbered Stop Pill + Mini 1 -> 2 -> 3 -> 4 Dots */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
        <span className="rounded-md border border-[#1E6BFF]/40 bg-[#1E6BFF]/15 px-2 py-0.5 font-tabular text-[10px] font-semibold text-[#60A5FA]">
          {totalStops > 0
            ? `Stop #${safeStopNum} of ${totalStops} · ${placesLeft} left`
            : 'Standby · 0 stops'}
        </span>

        {dotCount > 0 && (
          <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
            {Array.from({ length: dotCount }, (_, i) => {
              const done = i < safeStopNum - 1;
              const current = i === safeStopNum - 1;
              return (
                <span key={i} className="inline-flex items-center gap-0.5">
                  <span
                    className={cn(
                      'inline-flex h-4 w-4 items-center justify-center rounded-full font-tabular text-[8.5px] font-bold',
                      done
                        ? 'bg-[#00E58F] text-[#04081A]'
                        : current
                          ? 'bg-[#00D8FF] text-[#04081A]'
                          : 'bg-[#1E293B] text-[var(--ink-muted)]'
                    )}
                  >
                    {i + 1}
                  </span>
                  {i < dotCount - 1 && (
                    <span className="text-[8px] text-[var(--ink-muted)]">→</span>
                  )}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </button>
  );
});
