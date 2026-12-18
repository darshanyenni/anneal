import type { GeoBounds } from '@/types/simulation';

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
    label: 'Visakhapatnam & Andhra Pradesh Corridor',
    center: [17.7041, 83.2976],
    zoom: 8,
    minLat: 16.5,
    maxLat: 18.35,
    minLng: 80.6,
    maxLng: 83.95,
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

/**
 * Dynamically normalize an arbitrary set of GPS coordinates (including the depot)
 * proportionally into [0.12, 0.88] on both X and Y axes with exact inverse GeoBounds.
 */
export function normalizeDatasetCoordinates(
  points: Array<{ lat: number; lng: number }>
): {
  coords: Array<[number, number]>;
  bounds: GeoBounds;
  rawBounds: GeoBounds;
} {
  if (points.length === 0) {
    const def = CORRIDOR_BOUNDS['deccan-monsoon'];
    return {
      coords: [],
      bounds: {
        minLat: def.minLat,
        maxLat: def.maxLat,
        minLng: def.minLng,
        maxLng: def.maxLng,
      },
      rawBounds: {
        minLat: def.minLat,
        maxLat: def.maxLat,
        minLng: def.minLng,
        maxLng: def.maxLng,
      },
    };
  }

  let rawMinLat = Infinity;
  let rawMaxLat = -Infinity;
  let rawMinLng = Infinity;
  let rawMaxLng = -Infinity;

  for (const p of points) {
    if (p.lat < rawMinLat) rawMinLat = p.lat;
    if (p.lat > rawMaxLat) rawMaxLat = p.lat;
    if (p.lng < rawMinLng) rawMinLng = p.lng;
    if (p.lng > rawMaxLng) rawMaxLng = p.lng;
  }

  // Ensure non-zero spans so single-point / collinear datasets center cleanly
  const minSpan = 0.05;
  let minLat = rawMinLat;
  let maxLat = rawMaxLat;
  let minLng = rawMinLng;
  let maxLng = rawMaxLng;

  if (maxLat - minLat < minSpan) {
    const mid = (minLat + maxLat) / 2;
    minLat = mid - minSpan / 2;
    maxLat = mid + minSpan / 2;
  }
  if (maxLng - minLng < minSpan) {
    const mid = (minLng + maxLng) / 2;
    minLng = mid - minSpan / 2;
    maxLng = mid + minSpan / 2;
  }

  const spanLat = maxLat - minLat;
  const spanLng = maxLng - minLng;
  const targetSpan = 0.88 - 0.12; // 0.76

  const coords: Array<[number, number]> = points.map((p) => {
    const wx = 0.12 + ((p.lng - minLng) / spanLng) * targetSpan;
    const wy = 0.88 - ((p.lat - minLat) / spanLat) * targetSpan;
    return [wx, wy];
  });

  // Compute exact 0..1 inverse bounds so worldToLatLng recovers original GPS coords
  const fullSpanLng = spanLng / targetSpan;
  const fullMinLng = minLng - 0.12 * fullSpanLng;
  const fullMaxLng = fullMinLng + fullSpanLng;

  const fullSpanLat = spanLat / targetSpan;
  const fullMaxLat = maxLat + 0.12 * fullSpanLat;
  const fullMinLat = fullMaxLat - fullSpanLat;

  return {
    coords,
    bounds: {
      minLat: fullMinLat,
      maxLat: fullMaxLat,
      minLng: fullMinLng,
      maxLng: fullMaxLng,
    },
    rawBounds: {
      minLat,
      maxLat,
      minLng,
      maxLng,
    },
  };
}

export function worldToLatLng(
  wx: number,
  wy: number,
  scenarioId: string,
  customBounds?: GeoBounds
): [number, number] {
  const b = customBounds ?? getCorridorBounds(scenarioId);
  const clampedX = Math.max(0, Math.min(1, wx));
  const clampedY = Math.max(0, Math.min(1, wy));
  const lat = b.maxLat - clampedY * (b.maxLat - b.minLat);
  const lng = b.minLng + clampedX * (b.maxLng - b.minLng);
  return [lat, lng];
}

export function latLngToWorld(
  lat: number,
  lng: number,
  scenarioId: string,
  customBounds?: GeoBounds
): [number, number] {
  const b = customBounds ?? getCorridorBounds(scenarioId);
  const safeLat = Number.isFinite(lat) ? lat : (b.minLat + b.maxLat) / 2;
  const safeLng = Number.isFinite(lng) ? lng : (b.minLng + b.maxLng) / 2;
  const rawX = (safeLng - b.minLng) / Math.max(1e-6, b.maxLng - b.minLng);
  const rawY = (b.maxLat - safeLat) / Math.max(1e-6, b.maxLat - b.minLat);

  // Preserve exact linear mapping inside [0.06, 0.94] and softly compress
  // out-of-range coordinates so multiple outside pins never stack onto one spot.
  const softFit = (v: number) => {
    if (v >= 0.06 && v <= 0.94) return v;
    if (v < 0.06) return 0.06 - 0.045 * Math.tanh((0.06 - v) * 1.4);
    return 0.94 + 0.045 * Math.tanh((v - 0.94) * 1.4);
  };

  return [softFit(rawX), softFit(rawY)];
}

export function worldRadiusToMeters(
  worldRadius: number,
  scenarioId: string,
  customBounds?: GeoBounds
): number {
  const b = customBounds ?? getCorridorBounds(scenarioId);
  const latSpanMeters = (b.maxLat - b.minLat) * 111_000;
  return Math.max(1500, worldRadius * latSpanMeters);
}
