import { isHubDisabled } from '@/engine/scenarios';
import type { ScenarioGraph, WarehouseSolution } from '@/types/simulation';

export type EnterpriseHubStatus =
  | 'operational'
  | 'congested'
  | 'low-stock'
  | 'inactive';

export interface EnterpriseHubRecord {
  id: number;
  code: string;
  name: string;
  location: string;
  zone: string;
  x: number; // normalized [0..1]
  y: number;
  x3d: number; // non-overlapping 3D world coords
  z3d: number;
  capacity: number;
  inventory: number;
  available: number;
  utilizationPct: number;
  status: EnterpriseHubStatus;
  statusNote?: string;
  incomingTrucks: string[];
  outgoingTrucks: string[];
  pendingShipments: number;
  docksAvailable: number;
  docksTotal: number;
  connectedHubIds: number[];
  isSimulated: true;
  isDensityFeeder?: boolean;
}

export interface EnterpriseFreightLane {
  id: string;
  fromId: number;
  toId: number;
  status: 'active' | 'congested' | 'inactive';
  dailyVolume: number;
}

export const HUB_STATUS_META: Record<
  EnterpriseHubStatus,
  {
    label: string;
    hex: string;
    badgeClass: string;
    dotClass: string;
    barClass: string;
  }
> = {
  operational: {
    label: 'Operational',
    hex: '#10B981',
    badgeClass: 'border-[#10B981]/45 bg-[#10B981]/12 text-[#34D399]',
    dotClass: 'bg-[#10B981]',
    barClass: 'bg-[#10B981]',
  },
  congested: {
    label: 'Congested',
    hex: '#EF4444',
    badgeClass: 'border-[#EF4444]/45 bg-[#EF4444]/12 text-[#F87171]',
    dotClass: 'bg-[#EF4444]',
    barClass: 'bg-[#EF4444]',
  },
  'low-stock': {
    label: 'Low-Stock',
    hex: '#F59E0B',
    badgeClass: 'border-[#F59E0B]/45 bg-[#F59E0B]/12 text-[#FBBF24]',
    dotClass: 'bg-[#F59E0B]',
    barClass: 'bg-[#F59E0B]',
  },
  inactive: {
    label: 'Inactive',
    hex: '#64748B',
    badgeClass: 'border-[#64748B]/45 bg-[#64748B]/14 text-[#94A3B8]',
    dotClass: 'bg-[#64748B]',
    barClass: 'bg-[#64748B]',
  },
};

const ZONE_NAMES = [
  'North Coastal',
  'Port Industrial',
  'Central Metro',
  'West Highway',
  'South Delta',
  'Inland Rail',
];

function makeHubCode(label: string, idx: number): string {
  const clean = label
    .replace(/hub|core|depot/gi, '')
    .trim()
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 3)
    .padEnd(3, 'X');
  return `HUB-${clean}-${String(idx + 1).padStart(2, '0')}`;
}

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Deterministic minimum-spacing collision guard so 3D warehouse buildings
 * never overlap or clip into each other regardless of hub count.
 */
function resolveCollisions(
  items: Array<{ x3d: number; z3d: number }>,
  minDist: number
) {
  for (let pass = 0; pass < 14; pass += 1) {
    let moved = false;
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const dx = items[j].x3d - items[i].x3d;
        const dz = items[j].z3d - items[i].z3d;
        const dist = Math.hypot(dx, dz) || 0.001;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.52;
          const nx = dx / dist;
          const nz = dz / dist;
          items[i].x3d -= nx * push;
          items[i].z3d -= nz * push;
          items[j].x3d += nx * push;
          items[j].z3d += nz * push;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
}

export function buildEnterpriseHubNetwork(params: {
  graph: ScenarioGraph | null | undefined;
  solution: WarehouseSolution | null;
  densityDemo: boolean;
}): {
  hubs: EnterpriseHubRecord[];
  lanes: EnterpriseFreightLane[];
} {
  const { graph, solution, densityDemo } = params;
  const candidateHubs = graph?.candidateHubs ?? [];
  const disruptions = graph?.disruptions ?? [];

  const spread = densityDemo ? 44 : 34;

  const baseHubs: EnterpriseHubRecord[] = candidateHubs.map((h, idx) => {
    const offline = isHubDisabled(h, disruptions);
    const active = solution ? solution.activeHubIds.includes(h.id) : true;
    const rawCap = Math.max(
      120,
      solution?.hubCapacities[h.id] ?? h.capacity ?? 260
    );
    const rawLoad = solution?.hubLoads[h.id] ?? 0;

    // Derive realistic inventory so demo always showcases clear status diversity
    const r = deterministicHash(h.id + 11);
    let inventory = rawLoad;
    if (offline) {
      inventory = 0;
    } else if (inventory <= 0) {
      if (idx === 2) {
        inventory = Math.round(rawCap * 0.91);
      } else if (idx === 5) {
        inventory = Math.round(rawCap * 0.21);
      } else if (idx === 8 && !active) {
        inventory = 0;
      } else {
        inventory = Math.round(rawCap * (0.42 + r * 0.36));
      }
    }

    const utilPct = offline
      ? 0
      : Math.min(100, Math.round((inventory / rawCap) * 100));
    const available = Math.max(0, rawCap - inventory);

    let status: EnterpriseHubStatus = 'operational';
    let statusNote: string | undefined;
    if (offline || (!active && inventory === 0)) {
      status = 'inactive';
      statusNote = offline
        ? 'Offline — outage simulated. Outbound lanes rerouted.'
        : 'Standby hub — inactive in current allocation wave.';
    } else if (utilPct >= 85) {
      status = 'congested';
      statusNote = 'High yard saturation. Consider rebalancing inbound wave.';
    } else if (utilPct <= 26) {
      status = 'low-stock';
      statusNote = 'Buffer stock below 26% threshold. Replenishment queued.';
    }

    const docksTotal = 6 + (idx % 3) * 2;
    const docksAvailable =
      status === 'inactive'
        ? 0
        : status === 'congested'
          ? Math.max(0, Math.floor(docksTotal * 0.15))
          : Math.max(2, docksTotal - Math.round((utilPct / 100) * (docksTotal - 1)));

    const inCount = status === 'inactive' ? 0 : 1 + (idx % 3);
    const outCount = status === 'inactive' ? 0 : 1 + ((idx + 1) % 3);
    const incomingTrucks = Array.from(
      { length: inCount },
      (_, k) => `T${((idx * 2 + k) % 14) + 1}`
    );
    const outgoingTrucks = Array.from(
      { length: outCount },
      (_, k) => `T${((idx * 2 + k + 3) % 14) + 1}`
    );

    const assignedStops = solution
      ? solution.assignments.filter((hid, nIdx) => nIdx > 0 && hid === h.id).length
      : 3 + (idx % 5);

    const cleanName = h.label.replace(/\s+Hub$/i, '').trim() + (idx === 0 ? ' Core' : ' Hub');
    return {
      id: h.id,
      code: makeHubCode(h.label, idx),
      name: cleanName,
      location: `${h.label} · Andhra Pradesh`,
      zone: ZONE_NAMES[idx % ZONE_NAMES.length],
      x: h.x,
      y: h.y,
      x3d: (h.x - 0.5) * spread,
      z3d: (h.y - 0.5) * spread * 0.86,
      capacity: rawCap,
      inventory,
      available,
      utilizationPct: utilPct,
      status,
      statusNote,
      incomingTrucks,
      outgoingTrucks,
      pendingShipments: status === 'inactive' ? 0 : Math.max(2, assignedStops * 2),
      docksAvailable,
      docksTotal,
      connectedHubIds: [],
      isSimulated: true,
    };
  });

  // Optionally add regional feeder hubs for large-scale InstancedMesh density demo (36 total)
  const hubs: EnterpriseHubRecord[] = [...baseHubs];
  if (densityDemo) {
    const targetTotal = Math.max(36, baseHubs.length + 22);
    for (let i = baseHubs.length; i < targetTotal; i += 1) {
      const k = i - baseHubs.length;
      const angle = (k / (targetTotal - baseHubs.length)) * Math.PI * 2;
      const ringRadius = 15 + (k % 3) * 7.5;
      const cap = 160 + (k % 4) * 35;
      const r = deterministicHash(i * 3.17);
      const isOff = k % 9 === 8;
      const isCong = !isOff && k % 7 === 3;
      const isLow = !isOff && !isCong && k % 6 === 4;
      const inv = isOff
        ? 0
        : isCong
          ? Math.round(cap * 0.9)
          : isLow
            ? Math.round(cap * 0.2)
            : Math.round(cap * (0.4 + r * 0.38));
      const util = isOff ? 0 : Math.round((inv / cap) * 100);
      const status: EnterpriseHubStatus = isOff
        ? 'inactive'
        : isCong
          ? 'congested'
          : isLow
            ? 'low-stock'
            : 'operational';
      hubs.push({
        id: 100 + k,
        code: `HUB-FD-${String(k + 1).padStart(2, '0')}`,
        name: `Feeder Node ${String(k + 1).padStart(2, '0')}`,
        location: `AP Corridor Sector ${String((k % 6) + 1)}`,
        zone: ZONE_NAMES[k % ZONE_NAMES.length],
        x: 0.5 + Math.cos(angle) * 0.42,
        y: 0.5 + Math.sin(angle) * 0.42,
        x3d: Math.cos(angle) * ringRadius,
        z3d: Math.sin(angle) * ringRadius * 0.85,
        capacity: cap,
        inventory: inv,
        available: Math.max(0, cap - inv),
        utilizationPct: util,
        status,
        statusNote:
          status === 'congested'
            ? 'Elevated feeder staging queue.'
            : status === 'low-stock'
              ? 'Scheduled micro-replenishment pending.'
              : status === 'inactive'
                ? 'Feeder offline for maintenance.'
                : undefined,
        incomingTrucks: isOff ? [] : [`T${(k % 12) + 1}`],
        outgoingTrucks: isOff ? [] : [`T${((k + 4) % 12) + 1}`],
        pendingShipments: isOff ? 0 : 1 + (k % 5),
        docksAvailable: isOff ? 0 : isCong ? 1 : 3,
        docksTotal: 4,
        connectedHubIds: [],
        isSimulated: true,
        isDensityFeeder: true,
      });
    }
  }

  // Ensure crisp non-overlapping spacing between every hub building
  resolveCollisions(hubs, densityDemo ? 6.2 : 7.4);

  // Build clean freight corridor lanes (connect each hub to nearest 2 neighbors)
  const lanes: EnterpriseFreightLane[] = [];
  const seen = new Set<string>();
  const adj = new Map<number, Set<number>>();
  hubs.forEach((h) => adj.set(h.id, new Set()));

  for (let i = 0; i < hubs.length; i += 1) {
    const a = hubs[i];
    const neighbors = hubs
      .filter((b) => b.id !== a.id)
      .map((b) => ({
        b,
        dist: Math.hypot(b.x3d - a.x3d, b.z3d - a.z3d),
      }))
      .sort((p, q) => p.dist - q.dist)
      .slice(0, densityDemo ? 2 : 2);

    for (const { b } of neighbors) {
      const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      adj.get(a.id)?.add(b.id);
      adj.get(b.id)?.add(a.id);

      const status: EnterpriseFreightLane['status'] =
        a.status === 'inactive' || b.status === 'inactive'
          ? 'inactive'
          : a.status === 'congested' || b.status === 'congested'
            ? 'congested'
            : 'active';

      lanes.push({
        id: key,
        fromId: a.id,
        toId: b.id,
        status,
        dailyVolume: status === 'inactive' ? 0 : 12 + ((a.id + b.id) % 18) * 2,
      });
    }
  }

  for (const h of hubs) {
    h.connectedHubIds = Array.from(adj.get(h.id) ?? []);
  }

  return { hubs, lanes };
}
