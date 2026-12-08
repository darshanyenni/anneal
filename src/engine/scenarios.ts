import type {
  CandidateHub,
  DisruptionEvent,
  DockResource,
  ScenarioGraph,
  ScenarioNode,
  ShipmentTask,
} from '@/types/simulation';

/**
 * Fast deterministic 32-bit PRNG (Mulberry32).
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampCoord(v: number): number {
  return Math.max(0.05, Math.min(0.95, v));
}

function gaussianPair(rng: () => number): [number, number] {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const r = Math.sqrt(-2 * Math.log(u1));
  const theta = 2 * Math.PI * u2;
  return [r * Math.cos(theta), r * Math.sin(theta)];
}

const SCENARIO_SEEDS: Record<string, number> = {
  'deccan-monsoon': 104729,
  'rotterdam-ruhr': 224737,
  'tokyo-micro': 350377,
  'pacific-med-air': 479909,
  'pacific-medair': 479909,
};

interface ClusterCenter {
  x: number;
  y: number;
  spreadX: number;
  spreadY: number;
  weight: number;
  name: string;
}

function getTopologyClusters(scenarioId: string): {
  depot: { x: number; y: number; label: string };
  clusters: ClusterCenter[];
  tightWindows: boolean;
  highPriorityBias: boolean;
} {
  switch (scenarioId) {
    case 'rotterdam-ruhr':
      return {
        depot: { x: 0.14, y: 0.52, label: 'EUROPOORT' },
        clusters: [
          { x: 0.24, y: 0.48, spreadX: 0.06, spreadY: 0.14, weight: 0.28, name: 'RTM' },
          { x: 0.45, y: 0.36, spreadX: 0.08, spreadY: 0.1, weight: 0.18, name: 'ARN' },
          { x: 0.62, y: 0.56, spreadX: 0.09, spreadY: 0.12, weight: 0.24, name: 'DUS' },
          { x: 0.78, y: 0.44, spreadX: 0.08, spreadY: 0.13, weight: 0.2, name: 'DTM' },
          { x: 0.86, y: 0.68, spreadX: 0.06, spreadY: 0.1, weight: 0.1, name: 'CGN' },
        ],
        tightWindows: false,
        highPriorityBias: false,
      };
    case 'tokyo-micro':
      return {
        depot: { x: 0.52, y: 0.56, label: 'TOKYO BAY' },
        clusters: [
          { x: 0.44, y: 0.42, spreadX: 0.07, spreadY: 0.07, weight: 0.25, name: 'SHINJUKU' },
          { x: 0.58, y: 0.38, spreadX: 0.07, spreadY: 0.07, weight: 0.22, name: 'UENO' },
          { x: 0.36, y: 0.58, spreadX: 0.08, spreadY: 0.07, weight: 0.2, name: 'SHIBUYA' },
          { x: 0.68, y: 0.54, spreadX: 0.08, spreadY: 0.08, weight: 0.18, name: 'CHIBA' },
          { x: 0.32, y: 0.76, spreadX: 0.08, spreadY: 0.06, weight: 0.15, name: 'YOKOHAMA' },
        ],
        tightWindows: true,
        highPriorityBias: false,
      };
    case 'pacific-med-air':
    case 'pacific-medair':
      return {
        depot: { x: 0.5, y: 0.5, label: 'CENTRAL HUB' },
        clusters: [
          { x: 0.2, y: 0.24, spreadX: 0.05, spreadY: 0.05, weight: 0.2, name: 'LUZON' },
          { x: 0.78, y: 0.22, spreadX: 0.05, spreadY: 0.05, weight: 0.18, name: 'GUAM' },
          { x: 0.24, y: 0.76, spreadX: 0.06, spreadY: 0.05, weight: 0.22, name: 'CEBU' },
          { x: 0.74, y: 0.74, spreadX: 0.06, spreadY: 0.06, weight: 0.2, name: 'PALAU' },
          { x: 0.52, y: 0.2, spreadX: 0.05, spreadY: 0.04, weight: 0.2, name: 'OKINAWA' },
        ],
        tightWindows: true,
        highPriorityBias: true,
      };
    case 'deccan-monsoon':
    default:
      return {
        depot: { x: 0.46, y: 0.48, label: 'PUNE-HYD CORE' },
        clusters: [
          { x: 0.18, y: 0.32, spreadX: 0.05, spreadY: 0.08, weight: 0.24, name: 'BOM' },
          { x: 0.32, y: 0.42, spreadX: 0.05, spreadY: 0.06, weight: 0.2, name: 'PNQ' },
          { x: 0.62, y: 0.48, spreadX: 0.08, spreadY: 0.08, weight: 0.26, name: 'HYD' },
          { x: 0.54, y: 0.78, spreadX: 0.07, spreadY: 0.07, weight: 0.2, name: 'BLR' },
          { x: 0.8, y: 0.68, spreadX: 0.06, spreadY: 0.07, weight: 0.1, name: 'MAA' },
        ],
        tightWindows: false,
        highPriorityBias: false,
      };
  }
}

export function generateScenarioGraph(
  scenarioId: string,
  nodeScale: number,
  resourceCount: number,
  disruptions: DisruptionEvent[] = []
): ScenarioGraph {
  const seed = SCENARIO_SEEDS[scenarioId] ?? 104729;
  const rng = mulberry32(seed + nodeScale * 31 + resourceCount * 17);
  const topo = getTopologyClusters(scenarioId);

  const nodes: ScenarioNode[] = [];
  // Node 0 is always the primary Depot / Core
  nodes.push({
    id: 0,
    x: topo.depot.x,
    y: topo.depot.y,
    demand: 0,
    priority: 3,
    clusterId: -1,
    windowStart: 0,
    windowEnd: 24,
    serviceTime: 0,
    isDepot: true,
    label: topo.depot.label,
  });

  // Cumulative cluster weights
  const cumWeights: number[] = [];
  let sumW = 0;
  for (const c of topo.clusters) {
    sumW += c.weight;
    cumWeights.push(sumW);
  }

  for (let i = 1; i < nodeScale; i++) {
    const r = rng() * sumW;
    let cIdx = 0;
    while (cIdx < cumWeights.length - 1 && r > cumWeights[cIdx]) {
      cIdx++;
    }
    const c = topo.clusters[cIdx];
    const [gx, gy] = gaussianPair(rng);
    let x = clampCoord(c.x + gx * c.spreadX);
    let y = clampCoord(c.y + gy * c.spreadY);

    // Tokyo bayfront cutout: push points out of bay rectangle [0.48..0.64, 0.52..0.72]
    if (scenarioId === 'tokyo-micro' && x > 0.48 && x < 0.64 && y > 0.52 && y < 0.72) {
      x = x < 0.56 ? 0.46 : 0.66;
    }

    const baseDemand = 4 + Math.floor(rng() * 14);
    const priority = topo.highPriorityBias
      ? rng() > 0.45
        ? 3
        : 2
      : rng() > 0.72
        ? 3
        : rng() > 0.35
          ? 2
          : 1;

    const winStart = topo.tightWindows
      ? Math.floor(rng() * 14)
      : Math.floor(rng() * 12);
    const winSpan = topo.tightWindows ? 2 + Math.floor(rng() * 3) : 4 + Math.floor(rng() * 6);

    nodes.push({
      id: i,
      x,
      y,
      demand: baseDemand,
      priority,
      clusterId: cIdx,
      windowStart: winStart,
      windowEnd: Math.min(24, winStart + winSpan),
      serviceTime: 0.25 + Math.floor(rng() * 3) * 0.25,
      label: `${c.name}-${String(i).padStart(3, '0')}`,
    });
  }

  // Generate candidate hubs (2.5x resourceCount, capped between 12 and 48)
  const hubCount = Math.min(48, Math.max(12, Math.round(resourceCount * 2.2)));
  const candidateHubs: CandidateHub[] = [];
  const totalDemand = nodes.reduce((acc, n) => acc + n.demand, 0);
  const avgHubCap = Math.max(40, Math.ceil((totalDemand / Math.max(2, resourceCount)) * 1.28));

  for (let h = 0; h < hubCount; h++) {
    const c = topo.clusters[h % topo.clusters.length];
    const [gx, gy] = gaussianPair(rng);
    const hx = clampCoord(c.x + gx * (c.spreadX * 1.35));
    const hy = clampCoord(c.y + gy * (c.spreadY * 1.35));
    candidateHubs.push({
      id: h,
      x: hx,
      y: hy,
      capacity: Math.round(avgHubCap * (0.85 + rng() * 0.35)),
      fixedCost: Math.round(60 + rng() * 80),
      label: `HUB-${String(h + 1).padStart(2, '0')}`,
    });
  }

  // Generate shipments & docks for Scheduling domain
  const dockCount = Math.max(3, Math.min(16, Math.round(resourceCount * 0.6)));
  const docks: DockResource[] = Array.from({ length: dockCount }, (_, idx) => ({
    id: idx,
    label: `DOCK-${String(idx + 1).padStart(2, '0')}`,
    capacityWeight: 1,
  }));

  const shipmentCount = Math.min(96, Math.max(24, Math.round(nodeScale * 0.28)));
  const shipments: ShipmentTask[] = [];
  for (let s = 0; s < shipmentCount; s++) {
    const duration = 1 + Math.floor(rng() * 3); // 1..3 slots
    const earliestStart = Math.floor(rng() * 10);
    const slack = 2 + Math.floor(rng() * 6);
    shipments.push({
      id: s,
      originHub: s % topo.clusters.length,
      duration,
      earliestStart,
      dueTime: Math.min(23, earliestStart + duration + slack),
      priority: rng() > 0.7 ? 3 : rng() > 0.35 ? 2 : 1,
      conflictGroup: Math.floor(rng() * Math.max(3, Math.floor(dockCount * 0.8))),
      label: `WV-${String(s + 1).padStart(3, '0')}`,
    });
  }

  return {
    scenarioId,
    seed,
    nodeScale,
    resourceCount,
    nodes,
    candidateHubs,
    shipments,
    docks,
    disruptions,
  };
}

/**
 * Computes spatial distance between two normalized points scaled to ~1000km corridor.
 */
export function distKm(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy) * 850;
}

/**
 * Computes edge traversal penalty factor from active flood_corridor disruptions.
 */
export function edgeDisruptionPenalty(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  disruptions: DisruptionEvent[]
): number {
  let factor = 1;
  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5;
  for (const d of disruptions) {
    const dx = d.x > 1 ? d.x / 100 : d.x;
    const dy = d.y > 1 ? d.y / 100 : d.y;
    const rad = d.radius ?? 0.14;
    if (d.type === 'flood_corridor') {
      const distMid = Math.hypot(mx - dx, my - dy);
      if (distMid < rad) {
        factor += 3.5 * (1 - distMid / rad);
      }
    }
  }
  return factor;
}

/**
 * Computes node demand multiplier from active demand_spike disruptions.
 */
export function nodeDemandWithChaos(
  node: ScenarioNode,
  disruptions: DisruptionEvent[]
): number {
  let mult = 1;
  for (const d of disruptions) {
    if (d.type === 'demand_spike') {
      const dx = d.x > 1 ? d.x / 100 : d.x;
      const dy = d.y > 1 ? d.y / 100 : d.y;
      const rad = d.radius ?? 0.16;
      if (Math.hypot(node.x - dx, node.y - dy) < rad) {
        mult = 3;
        break;
      }
    }
  }
  return node.demand * mult;
}

/**
 * Checks if a candidate hub is disabled by a nearby hub_outage disruption.
 */
export function isHubDisabled(
  hub: CandidateHub,
  disruptions: DisruptionEvent[]
): boolean {
  for (const d of disruptions) {
    if (d.type === 'hub_outage') {
      const dx = d.x > 1 ? d.x / 100 : d.x;
      const dy = d.y > 1 ? d.y / 100 : d.y;
      const rad = d.radius ?? 0.15;
      if (Math.hypot(hub.x - dx, hub.y - dy) < rad) {
        return true;
      }
    }
  }
  return false;
}
