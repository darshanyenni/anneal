import L from 'leaflet';
import type { TruckLiveStatus } from '@/types/simulation';

export function createWarehouseIcon(label: string): L.DivIcon {
  const html = `
    <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
      <div style="width:30px;height:30px;border-radius:7px;background:#14B8A6;border:2px solid #FFFFFF;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.35);">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 20V8l9-4 9 4v12" />
          <path d="M2 20h20" />
          <path d="M7 20v-7h4v7" />
          <path d="M13 20v-7h4v7" />
        </svg>
      </div>
      <div style="margin-top:2px;padding:1px 5px;border-radius:4px;background:rgba(15,23,42,0.92);color:#F8FAFC;font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:600;white-space:nowrap;border:1px solid #1E293B;">
        ${label}
      </div>
    </div>
  `;
  return L.divIcon({
    className: '',
    html,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function createTruckIcon(
  truckNumber: number,
  selected: boolean,
  overloaded: boolean,
  liveStatus?: TruckLiveStatus,
  headingDeg = 0
): L.DivIcon {
  const bg = overloaded
    ? '#EF4444'
    : liveStatus === 'Delayed'
      ? '#FF8C1A'
      : liveStatus === 'Loading'
        ? '#7C3AED'
        : liveStatus === 'At Depot'
          ? '#059669'
          : '#1E6BFF';
  const ring = selected
    ? '0 0 0 3px #00D8FF, 0 4px 12px rgba(0,216,255,0.45)'
    : '0 2px 8px rgba(2,6,23,0.45)';
  const html = `
    <div style="display:flex;align-items:center;gap:3px;transform:translate(-50%,-50%);padding:2px 6px 2px 4px;border-radius:7px;background:${bg};border:1.5px solid #FFFFFF;box-shadow:${ring};color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:700;white-space:nowrap;">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" style="transform:rotate(${Math.round(headingDeg)}deg);transform-origin:center;">
        <path d="M12 2L19 21L12 17L5 21L12 2Z" />
      </svg>
      <span>T${truckNumber}</span>
    </div>
  `;
  return L.divIcon({
    className: '',
    html,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function createCustomerIcon(
  stopNumber: number | null,
  priority: number,
  highlighted: boolean
): L.DivIcon {
  if (highlighted && stopNumber !== null) {
    const html = `
      <div style="transform:translate(-50%,-50%);width:18px;height:18px;border-radius:9999px;background:#2563EB;border:1.5px solid #FFFFFF;color:#FFFFFF;font-family:'JetBrains Mono',monospace;font-size:9px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,0.4);">
        ${stopNumber}
      </div>
    `;
    return L.divIcon({ className: '', html, iconSize: [0, 0], iconAnchor: [0, 0] });
  }

  const fill = priority === 3 ? '#F59E0B' : '#F8FAFC';
  const stroke = priority === 3 ? '#78350F' : '#0F172A';
  const html = `
    <div style="transform:translate(-50%,-50%);width:9px;height:9px;border-radius:9999px;background:${fill};border:1.5px solid ${stroke};box-shadow:0 1px 2px rgba(0,0,0,0.3);"></div>
  `;
  return L.divIcon({ className: '', html, iconSize: [0, 0], iconAnchor: [0, 0] });
}

export function createDisruptionIcon(label: string): L.DivIcon {
  const html = `
    <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
      <div style="width:24px;height:24px;border-radius:6px;background:#EF4444;border:1.5px solid #FFFFFF;color:#FFFFFF;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(239,68,68,0.45);">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/>
          <path d="M12 9v4"/>
          <path d="M12 17h.01"/>
        </svg>
      </div>
      <div style="margin-top:2px;padding:1px 5px;border-radius:4px;background:#7F1D1D;color:#FEE2E2;font-family:'JetBrains Mono',monospace;font-size:8px;font-weight:700;white-space:nowrap;">
        ${label}
      </div>
    </div>
  `;
  return L.divIcon({ className: '', html, iconSize: [0, 0], iconAnchor: [0, 0] });
}
