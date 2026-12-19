import type { TruckLiveStatus } from '@/types/simulation';
import { cn } from '@/lib/utils';

export interface TruckStatusPalette {
  label: string;
  badgeText: string;
  bodyMain: string;
  bodyDark: string;
  bodyTop: string;
  cabMain: string;
  glow: string;
  pillClass: string;
}

const TRUCK_PALETTES: Record<TruckLiveStatus, TruckStatusPalette> = {
  'En Route': {
    label: 'On Route',
    badgeText: 'ON ROUTE',
    bodyMain: '#1E6BFF',
    bodyDark: '#0B2C7A',
    bodyTop: '#60A5FA',
    cabMain: '#0284C7',
    glow: 'rgba(30, 107, 255, 0.55)',
    pillClass: 'border-[#1E6BFF]/50 bg-[#1E6BFF]/18 text-[#60A5FA]',
  },
  Delayed: {
    label: 'Delivering',
    badgeText: 'DELIVERING',
    bodyMain: '#FF8C1A',
    bodyDark: '#9A3412',
    bodyTop: '#FDBA74',
    cabMain: '#EA580C',
    glow: 'rgba(255, 140, 26, 0.55)',
    pillClass: 'border-[#FF8C1A]/50 bg-[#FF8C1A]/18 text-[#FF8C1A]',
  },
  Loading: {
    label: 'Loading',
    badgeText: 'LOADING',
    bodyMain: '#7C3AED',
    bodyDark: '#3B0764',
    bodyTop: '#C4B5FD',
    cabMain: '#6D28D9',
    glow: 'rgba(124, 58, 237, 0.55)',
    pillClass: 'border-[#8B5CF6]/50 bg-[#8B5CF6]/18 text-[#C4B5FD]',
  },
  'At Depot': {
    label: 'Ready / Idle',
    badgeText: 'READY / IDLE',
    bodyMain: '#00C878',
    bodyDark: '#064E3B',
    bodyTop: '#6EE7B7',
    cabMain: '#059669',
    glow: 'rgba(0, 229, 143, 0.50)',
    pillClass: 'border-[#00E58F]/50 bg-[#00E58F]/15 text-[#00E58F]',
  },
};

export function getTruckStatusPalette(status: TruckLiveStatus): TruckStatusPalette {
  return TRUCK_PALETTES[status] ?? TRUCK_PALETTES['At Depot'];
}

interface Truck3DVisualProps {
  status: TruckLiveStatus;
  className?: string;
}

/**
 * Local 3D isometric side-angle cargo truck SVG illustration in 4 status colors.
 */
export function Truck3DVisual({ status, className }: Truck3DVisualProps) {
  const p = getTruckStatusPalette(status);

  return (
    <svg
      viewBox="0 0 120 72"
      fill="none"
      aria-hidden="true"
      className={cn('w-20 h-12 select-none', className)}
      style={{ filter: `drop-shadow(0 8px 12px ${p.glow})` }}
    >
      {/* Ground 3D shadow ellipse */}
      <ellipse cx="60" cy="63" rx="46" ry="5.5" fill="rgba(2, 6, 23, 0.65)" />

      {/* 3D Cargo Box - Top Roof Face */}
      <polygon
        points="16,22 66,11 82,19 32,30"
        fill={p.bodyTop}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="0.9"
      />
      {/* 3D Cargo Box - Left Side Panel */}
      <polygon
        points="16,22 32,30 32,52 16,44"
        fill={p.bodyDark}
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="0.9"
      />
      {/* 3D Cargo Box - Front/Right Main Panel */}
      <polygon
        points="32,30 82,19 82,42 32,52"
        fill={p.bodyMain}
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="0.9"
      />
      {/* Subtle 3D Cargo Container Ribs */}
      <line x1="44" y1="27.5" x2="44" y2="49.5" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
      <line x1="56" y1="25" x2="56" y2="47" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
      <line x1="68" y1="22.5" x2="68" y2="44.5" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />

      {/* Chassis Rail */}
      <polygon points="30,52 102,38 102,43 30,56" fill="#0F172A" />

      {/* 3D Cab Roof */}
      <polygon
        points="82,25 96,22 104,27 90,30"
        fill={p.bodyTop}
        stroke="rgba(255,255,255,0.4)"
        strokeWidth="0.8"
      />
      {/* 3D Cab Side & Front */}
      <polygon
        points="82,25 90,30 90,46 82,42"
        fill={p.bodyDark}
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="0.8"
      />
      <polygon
        points="90,30 104,27 107,38 105,44 90,46"
        fill={p.cabMain}
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="0.8"
      />
      {/* Reflective 3D Windshield */}
      <polygon
        points="92,31.5 103,29 105,36 92,38"
        fill="#BAE6FD"
        fillOpacity="0.85"
      />
      {/* Glowing Headlight */}
      <circle cx="105" cy="40.5" r="1.9" fill="#FDE047" />

      {/* 3D Wheels */}
      {[
        { cx: 43, cy: 54 },
        { cx: 68, cy: 49 },
        { cx: 96, cy: 45 },
      ].map((w, idx) => (
        <g key={idx}>
          <circle cx={w.cx} cy={w.cy} r="6.2" fill="#020617" stroke="#475569" strokeWidth="1.2" />
          <circle cx={w.cx} cy={w.cy} r="2.7" fill="#94A3B8" />
        </g>
      ))}
    </svg>
  );
}
