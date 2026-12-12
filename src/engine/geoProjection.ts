export interface CorridorBounds {
  id: string;
  label: string;
  center: [number, number]; // [lat, lng]
  zoom: number;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export const CORRIDOR_BOUNDS: Record<string, CorridorBounds> = {
  'deccan-monsoon': {
    id: 'deccan-monsoon',
    label: 'Mumbai–Pune–Hyderabad Demo Corridor',
    center: [18.2, 75.6],
    zoom: 7,
    minLat: 16.4,
    maxLat: 19.6,
    minLng: 72.7,
    maxLng: 78.8,
  },
  'rotterdam-ruhr': {
    id: 'rotterdam-ruhr',
    label: 'Rotterdam–Rhine–Ruhr Demo Corridor',
    center: [51.6, 5.9],
    zoom: 8,
    minLat: 50.7,
    maxLat: 52.3,
    minLng: 4.1,
    maxLng: 7.7,
  },
  'tokyo-micro': {
    id: 'tokyo-micro',
    label: 'Tokyo Bay Micro-Fulfillment Demo',
    center: [35.66, 139.78],
    zoom: 11,
    minLat: 35.42,
    maxLat: 35.86,
    minLng: 139.5,
    maxLng: 140.15,
  },
  'pacific-med-air': {
    id: 'pacific-med-air',
    label: 'Luzon–Mindoro Relief Demo Corridor',
    center: [14.15, 121.15],
    zoom: 8,
    minLat: 12.9,
    maxLat: 15.2,
    minLng: 119.9,
    maxLng: 122.4,
  },
};

export function getCorridorBounds(scenarioId: string): CorridorBounds {
  return CORRIDOR_BOUNDS[scenarioId] ?? CORRIDOR_BOUNDS['deccan-monsoon'];
}

export function worldToLatLng(
  wx: number,
  wy: number,
  scenarioId: string
): [number, number] {
  const b = getCorridorBounds(scenarioId);
  const clampedX = Math.max(0, Math.min(1, wx));
  const clampedY = Math.max(0, Math.min(1, wy));
  const lat = b.maxLat - clampedY * (b.maxLat - b.minLat);
  const lng = b.minLng + clampedX * (b.maxLng - b.minLng);
  return [lat, lng];
}

export function latLngToWorld(
  lat: number,
  lng: number,
  scenarioId: string
): [number, number] {
  const b = getCorridorBounds(scenarioId);
  const wx = (lng - b.minLng) / Math.max(1e-6, b.maxLng - b.minLng);
  const wy = (b.maxLat - lat) / Math.max(1e-6, b.maxLat - b.minLat);
  return [Math.max(0.05, Math.min(0.95, wx)), Math.max(0.05, Math.min(0.95, wy))];
}

export function worldRadiusToMeters(worldRadius: number, scenarioId: string): number {
  const b = getCorridorBounds(scenarioId);
  const latSpanMeters = (b.maxLat - b.minLat) * 111_000;
  return Math.max(1500, worldRadius * latSpanMeters);
}
