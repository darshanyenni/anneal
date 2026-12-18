export interface DefaultHubSeed {
  label: string;
  lat: number;
  lng: number;
}

export interface DefaultShipmentSeed {
  id: string;
  name: string;
  lat: number;
  lng: number;
  demand: number;
  priority: 1 | 2 | 3;
  windowStart: number;
  windowEnd: number;
  fuelCostInrPerKm: number;
}

export const VIZAG_DEPOT = {
  label: 'VIZAG-AP CORE',
  lat: 17.7041,
  lng: 83.2976,
};

export const VIZAG_AP_CORRIDOR_BOUNDS = {
  minLat: 16.5,
  maxLat: 18.35,
  minLng: 80.6,
  maxLng: 83.95,
};

/**
 * Real Visakhapatnam & Andhra Pradesh regional hubs surrounding VIZAG-AP CORE
 * across North, South, East, and West corridors.
 */
export const VIZAG_AP_HUBS: DefaultHubSeed[] = [
  { label: 'Gajuwaka Hub', lat: 17.6868, lng: 83.2185 },
  { label: 'Madhurawada Hub', lat: 17.8124, lng: 83.3568 },
  { label: 'Anakapalli Hub', lat: 17.6913, lng: 83.0039 },
  { label: 'Bheemunipatnam Hub', lat: 17.8902, lng: 83.4522 },
  { label: 'Auto Nagar Hub', lat: 17.7056, lng: 83.2044 },
  { label: 'Pendurthi Hub', lat: 17.8017, lng: 83.2045 },
  { label: 'Vizianagaram Hub', lat: 18.1067, lng: 83.3956 },
  { label: 'Srikakulam Hub', lat: 18.2949, lng: 83.8938 },
  { label: 'Kakinada Hub', lat: 16.9604, lng: 82.2381 },
  { label: 'Rajahmundry Hub', lat: 17.0005, lng: 81.804 },
  { label: 'Vijayawada Hub', lat: 16.5062, lng: 80.648 },
];

/**
 * 35 Kaggle logistics rows (KG-001 to KG-035) anchored across all four quadrants
 * of the Visakhapatnam & Andhra Pradesh corridor (lat 16.50..18.35, lng 80.60..83.95).
 */
export const DEFAULT_KAGGLE_VIZAG_SHIPMENTS: DefaultShipmentSeed[] = [
  // North-East Quadrant (Vizianagaram -> Srikakulam -> Coastal NE)
  { id: 'KG-001', name: 'Srikakulam-Town', lat: 18.2949, lng: 83.8938, demand: 43, priority: 2, windowStart: 12, windowEnd: 24, fuelCostInrPerKm: 19.39 },
  { id: 'KG-002', name: 'Vizianagaram-East', lat: 18.1067, lng: 83.3956, demand: 38, priority: 1, windowStart: 15, windowEnd: 24, fuelCostInrPerKm: 24.66 },
  { id: 'KG-003', name: 'Bheemunipatnam', lat: 17.8902, lng: 83.4522, demand: 40, priority: 3, windowStart: 20, windowEnd: 24, fuelCostInrPerKm: 21.45 },
  { id: 'KG-004', name: 'Madhurawada-IT', lat: 17.8124, lng: 83.3568, demand: 8, priority: 1, windowStart: 1, windowEnd: 13, fuelCostInrPerKm: 29.28 },
  { id: 'KG-005', name: 'Tagarapuvalasa', lat: 17.934, lng: 83.4315, demand: 4, priority: 3, windowStart: 18, windowEnd: 24, fuelCostInrPerKm: 27.14 },
  { id: 'KG-006', name: 'Chipurupalle', lat: 18.295, lng: 83.571, demand: 45, priority: 3, windowStart: 16, windowEnd: 24, fuelCostInrPerKm: 29.67 },
  { id: 'KG-007', name: 'Narasannapeta', lat: 18.348, lng: 83.948, demand: 20, priority: 3, windowStart: 4, windowEnd: 16, fuelCostInrPerKm: 18.45 },
  { id: 'KG-008', name: 'Amadalavalasa', lat: 18.342, lng: 83.802, demand: 15, priority: 1, windowStart: 17, windowEnd: 18, fuelCostInrPerKm: 21.42 },
  { id: 'KG-009', name: 'Bhogapuram-Port', lat: 18.021, lng: 83.498, demand: 37, priority: 3, windowStart: 20, windowEnd: 24, fuelCostInrPerKm: 20.35 },

  // North-West Quadrant (Pendurthi -> Araku -> Parvathipuram -> Narsipatnam North)
  { id: 'KG-010', name: 'Pendurthi-Jct', lat: 17.8017, lng: 83.2045, demand: 42, priority: 1, windowStart: 20, windowEnd: 22, fuelCostInrPerKm: 18.13 },
  { id: 'KG-011', name: 'Sabbavaram', lat: 17.791, lng: 83.112, demand: 43, priority: 2, windowStart: 17, windowEnd: 24, fuelCostInrPerKm: 20.91 },
  { id: 'KG-012', name: 'Srungavarapukota', lat: 18.114, lng: 83.142, demand: 16, priority: 3, windowStart: 7, windowEnd: 15, fuelCostInrPerKm: 26.15 },
  { id: 'KG-013', name: 'Araku-Valley', lat: 18.327, lng: 82.877, demand: 43, priority: 3, windowStart: 14, windowEnd: 22, fuelCostInrPerKm: 20.77 },
  { id: 'KG-014', name: 'Paderu-Depot', lat: 18.081, lng: 82.662, demand: 3, priority: 2, windowStart: 12, windowEnd: 21, fuelCostInrPerKm: 24.11 },
  { id: 'KG-015', name: 'Chintapalli', lat: 17.871, lng: 82.352, demand: 3, priority: 2, windowStart: 12, windowEnd: 24, fuelCostInrPerKm: 28.65 },
  { id: 'KG-016', name: 'Saluru-North', lat: 18.345, lng: 83.21, demand: 32, priority: 3, windowStart: 15, windowEnd: 24, fuelCostInrPerKm: 26.33 },
  { id: 'KG-017', name: 'Kottavalasa', lat: 17.892, lng: 83.186, demand: 4, priority: 3, windowStart: 20, windowEnd: 24, fuelCostInrPerKm: 22.74 },
  { id: 'KG-018', name: 'Bhadrachalam-NH', lat: 17.672, lng: 80.892, demand: 17, priority: 2, windowStart: 19, windowEnd: 24, fuelCostInrPerKm: 22.47 },

  // South-West Quadrant (Anakapalli -> Rajahmundry -> Kakinada -> Vijayawada)
  { id: 'KG-019', name: 'Vijayawada-West', lat: 16.5062, lng: 80.648, demand: 34, priority: 1, windowStart: 12, windowEnd: 15, fuelCostInrPerKm: 23.47 },
  { id: 'KG-020', name: 'Eluru-Corridor', lat: 16.7107, lng: 81.0952, demand: 18, priority: 2, windowStart: 19, windowEnd: 24, fuelCostInrPerKm: 20.12 },
  { id: 'KG-021', name: 'Rajahmundry-Hub', lat: 17.0005, lng: 81.804, demand: 10, priority: 3, windowStart: 1, windowEnd: 9, fuelCostInrPerKm: 25.61 },
  { id: 'KG-022', name: 'Kakinada-Port', lat: 16.9604, lng: 82.2381, demand: 15, priority: 2, windowStart: 2, windowEnd: 13, fuelCostInrPerKm: 22.37 },
  { id: 'KG-023', name: 'Tadepalligudem', lat: 16.814, lng: 81.527, demand: 23, priority: 1, windowStart: 14, windowEnd: 24, fuelCostInrPerKm: 28.23 },
  { id: 'KG-024', name: 'Nuzvid-Freight', lat: 16.788, lng: 80.846, demand: 24, priority: 3, windowStart: 20, windowEnd: 24, fuelCostInrPerKm: 27.08 },
  { id: 'KG-025', name: 'Tanuku-Terminal', lat: 16.754, lng: 81.681, demand: 39, priority: 3, windowStart: 18, windowEnd: 20, fuelCostInrPerKm: 25.33 },
  { id: 'KG-026', name: 'Khammam-Link', lat: 17.247, lng: 80.602, demand: 38, priority: 2, windowStart: 12, windowEnd: 22, fuelCostInrPerKm: 22.37 },
  { id: 'KG-027', name: 'Gudivada-Bay', lat: 16.501, lng: 80.992, demand: 23, priority: 1, windowStart: 4, windowEnd: 16, fuelCostInrPerKm: 20.52 },

  // South-East & Metro Vizag Quadrant (Gajuwaka -> Auto Nagar -> Tuni -> Coastal AP)
  { id: 'KG-028', name: 'Gajuwaka-Ind', lat: 17.6868, lng: 83.2185, demand: 42, priority: 3, windowStart: 20, windowEnd: 24, fuelCostInrPerKm: 27.31 },
  { id: 'KG-029', name: 'Auto-Nagar-Vizag', lat: 17.7056, lng: 83.2044, demand: 7, priority: 2, windowStart: 5, windowEnd: 17, fuelCostInrPerKm: 23.84 },
  { id: 'KG-030', name: 'Anakapalli-Bypass', lat: 17.6913, lng: 83.0039, demand: 14, priority: 2, windowStart: 13, windowEnd: 24, fuelCostInrPerKm: 20.7 },
  { id: 'KG-031', name: 'Tuni-Highway', lat: 17.358, lng: 82.546, demand: 42, priority: 1, windowStart: 3, windowEnd: 9, fuelCostInrPerKm: 20.34 },
  { id: 'KG-032', name: 'Atchutapuram-SEZ', lat: 17.548, lng: 82.976, demand: 20, priority: 3, windowStart: 20, windowEnd: 24, fuelCostInrPerKm: 19.98 },
  { id: 'KG-033', name: 'Yelamanchili', lat: 17.549, lng: 82.859, demand: 49, priority: 2, windowStart: 18, windowEnd: 24, fuelCostInrPerKm: 27.33 },
  { id: 'KG-034', name: 'Bhimavaram-SE', lat: 16.544, lng: 81.521, demand: 24, priority: 3, windowStart: 20, windowEnd: 23, fuelCostInrPerKm: 20.75 },
  { id: 'KG-035', name: 'Amalapuram-Coast', lat: 16.578, lng: 82.006, demand: 40, priority: 3, windowStart: 6, windowEnd: 13, fuelCostInrPerKm: 24.32 },
];

export function getCorridorLandmarks(scenarioId: string): DefaultHubSeed[] {
  if (scenarioId === 'rotterdam-ruhr') {
    return [
      { label: 'EUROPOORT CORE', lat: 51.9244, lng: 4.4777 },
      { label: 'Rotterdam Port', lat: 51.898, lng: 4.29 },
      { label: 'Arnhem Hub', lat: 51.9851, lng: 5.8987 },
      { label: 'Dusseldorf Gate', lat: 51.2277, lng: 6.7735 },
      { label: 'Dortmund Ring', lat: 51.5136, lng: 7.4653 },
      { label: 'Cologne South', lat: 50.9375, lng: 6.9603 },
    ];
  }
  if (scenarioId === 'tokyo-micro') {
    return [
      { label: 'TOKYO BAY CORE', lat: 35.658, lng: 139.7514 },
      { label: 'Shinjuku Micro', lat: 35.6895, lng: 139.6917 },
      { label: 'Ueno North', lat: 35.7141, lng: 139.7774 },
      { label: 'Shibuya West', lat: 35.658, lng: 139.7016 },
      { label: 'Chiba East', lat: 35.6074, lng: 140.1065 },
      { label: 'Yokohama South', lat: 35.4437, lng: 139.638 },
    ];
  }
  if (scenarioId === 'pacific-med-air' || scenarioId === 'pacific-medair') {
    return [
      { label: 'CENTRAL AIR HUB', lat: 14.5995, lng: 120.9842 },
      { label: 'Manila Bay', lat: 14.5547, lng: 121.0244 },
      { label: 'Batangas Port', lat: 13.7565, lng: 121.0583 },
      { label: 'Subic Airfield', lat: 14.7942, lng: 120.2797 },
      { label: 'Calapan Dock', lat: 13.4125, lng: 121.1803 },
      { label: 'Lucena East', lat: 13.9374, lng: 121.6172 },
    ];
  }
  return [VIZAG_DEPOT, ...VIZAG_AP_HUBS];
}
