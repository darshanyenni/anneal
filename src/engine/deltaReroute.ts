import type { RoutingSolution, ScenarioGraph, ScenarioNode } from '@/types/simulation';

export type SuddenDisruptionKind = 'cyclone' | 'roadblock' | 'traffic' | 'breakdown';

export interface RouteAlternativeOption {
  id: 'primary' | 'backup-a' | 'backup-b';
  title: string;
  subtitle: string;
  routes: number[][];
  totalDistanceKm: number;
  distanceDeltaKm: number;
  etaDeltaMin: number;
  fuelDeltaInr: number;
  riskLevel: 'High' | 'Medium' | 'Low';
  impactedTruckKey: string;
  neighborTruckKey: string | null;
  computeMs: number;
}

const KM_PER_UNIT = 48;

function routeDistKm(nodes: ScenarioNode[], route: number[]): number {
  if (route.length === 0 || nodes.length === 0) return 0;
  const depot = nodes[0];
  let px = depot.x;
  let py = depot.y;
  let sum = 0;
  for (const nid of route) {
    const nd = nodes[nid];
    if (!nd) continue;
    sum += Math.hypot(nd.x - px, nd.y - py);
    px = nd.x;
    py = nd.y;
  }
  sum += Math.hypot(depot.x - px, depot.y - py);
  return sum * KM_PER_UNIT;
}

function twoOptDetour(nodes: ScenarioNode[], route: number[]): number[] {
  if (route.length < 3) return route.slice();
  const best = route.slice();
  // Rotate/reverse middle segment to simulate corridor detour avoidance
  const mid = Math.floor(best.length / 2);
  const rotated = [...best.slice(mid), ...best.slice(0, mid)];
  const dOrig = routeDistKm(nodes, best);
  const dRot = routeDistKm(nodes, rotated);
  if (dRot <= dOrig * 1.18) {
    return rotated;
  }
  return best.slice().reverse();
}

export function computeDeltaAlternativeRoutes(params: {
  graph: ScenarioGraph;
  solution: RoutingSolution;
  kind: SuddenDisruptionKind;
  targetTruckIndex?: number | null;
  avgSpeedKmh: number;
  fuelPricePerL: number;
  fuelEfficiencyKmPerL: number;
}): {
  impactedTruckIndex: number;
  neighborTruckIndex: number | null;
  computeMs: number;
  options: RouteAlternativeOption[];
} {
  const t0 = performance.now();
  const {
    graph,
    solution,
    kind,
    targetTruckIndex,
    avgSpeedKmh,
    fuelPricePerL,
    fuelEfficiencyKmPerL,
  } = params;
  const nodes = graph.nodes;
  const baseRoutes = solution.routes.map((r) => r.slice());
  const cap = solution.vehicleCapacity ?? 120;

  // Pick impacted truck: explicit selection or first non-empty active route
  let impactedIdx =
    targetTruckIndex !== null &&
    targetTruckIndex !== undefined &&
    baseRoutes[targetTruckIndex]?.length > 0
      ? targetTruckIndex
      : baseRoutes.findIndex((r) => r.length > 0);
  if (impactedIdx < 0) impactedIdx = 0;

  const baseDistKm = Math.max(
    1,
    baseRoutes.reduce((acc, r) => acc + routeDistKm(nodes, r), 0)
  );

  // Penalty factor on Primary Route under the active disruption
  const primaryPenaltyKm =
    kind === 'breakdown'
      ? 14.5
      : kind === 'roadblock'
        ? 11.2
        : kind === 'cyclone'
          ? 9.4
          : 6.8;
  const primaryEtaDeltaMin =
    kind === 'breakdown'
      ? 38
      : kind === 'roadblock'
        ? 24
        : kind === 'cyclone'
          ? 21
          : 15;

  // Backup A: Local detour / 2-opt segment reordering on impacted truck only
  const backupARoutes = baseRoutes.map((r, idx) =>
    idx === impactedIdx ? twoOptDetour(nodes, r) : r
  );
  const backupADistKm = Math.max(
    1,
    backupARoutes.reduce((acc, r) => acc + routeDistKm(nodes, r), 0)
  );
  const backupADeltaKm = Number(
    (backupADistKm - baseDistKm + (kind === 'roadblock' ? 2.6 : 1.4)).toFixed(1)
  );
  const backupAEtaMin = Math.max(
    2,
    Math.round((backupADeltaKm / Math.max(18, avgSpeedKmh)) * 60) +
      (kind === 'cyclone' ? 6 : 3)
  );

  // Backup B: Split Load / Reassign 1-2 stops from impacted truck to nearest eligible neighbor with capacity headroom
  const backupBRoutes = baseRoutes.map((r) => r.slice());
  let neighborIdx: number | null = null;
  const impactedRoute = backupBRoutes[impactedIdx] ?? [];

  if (impactedRoute.length > 0) {
    const loads = backupBRoutes.map((r) =>
      r.reduce((s, nid) => s + (nodes[nid]?.demand ?? 0), 0)
    );
    // Find eligible neighbor truck with enough capacity headroom
    const stopToMove = impactedRoute[impactedRoute.length - 1];
    const stopDemand = nodes[stopToMove]?.demand ?? 10;

    let bestNeighbor = -1;
    let bestHeadroom = -1;
    for (let i = 0; i < backupBRoutes.length; i++) {
      if (i === impactedIdx) continue;
      const headroom = cap - loads[i];
      if (headroom >= stopDemand && headroom > bestHeadroom) {
        bestHeadroom = headroom;
        bestNeighbor = i;
      }
    }

    if (bestNeighbor >= 0) {
      neighborIdx = bestNeighbor;
      // Move 1 stop (or up to 2 stops on breakdown if capacity allows)
      const moved = backupBRoutes[impactedIdx].pop();
      if (moved !== undefined) {
        backupBRoutes[bestNeighbor].push(moved);
      }
      if (
        kind === 'breakdown' &&
        backupBRoutes[impactedIdx].length > 1 &&
        bestHeadroom - stopDemand >=
          (nodes[backupBRoutes[impactedIdx][backupBRoutes[impactedIdx].length - 1]]
            ?.demand ?? 10)
      ) {
        const moved2 = backupBRoutes[impactedIdx].pop();
        if (moved2 !== undefined) {
          backupBRoutes[bestNeighbor].push(moved2);
        }
      }
    }
  }

  const backupBDistKm = Math.max(
    1,
    backupBRoutes.reduce((acc, r) => acc + routeDistKm(nodes, r), 0)
  );
  const backupBDeltaKm = Number((backupBDistKm - baseDistKm).toFixed(1));
  const backupBEtaMin = Math.round(
    (backupBDeltaKm / Math.max(18, avgSpeedKmh)) * 60
  );

  const kmToInr = (deltaKm: number) =>
    Math.round((deltaKm / Math.max(0.5, fuelEfficiencyKmPerL)) * fuelPricePerL);

  const computeMs = Math.max(1, Math.round((performance.now() - t0) * 10) / 10);
  const impactedTruckKey = `T${impactedIdx + 1}`;
  const neighborTruckKey = neighborIdx !== null ? `T${neighborIdx + 1}` : null;

  const options: RouteAlternativeOption[] = [
    {
      id: 'primary',
      title: 'Primary Route',
      subtitle: `Keep ${impactedTruckKey} on original corridor`,
      routes: baseRoutes,
      totalDistanceKm: Number((baseDistKm + primaryPenaltyKm).toFixed(1)),
      distanceDeltaKm: primaryPenaltyKm,
      etaDeltaMin: primaryEtaDeltaMin,
      fuelDeltaInr: kmToInr(primaryPenaltyKm),
      riskLevel: 'High',
      impactedTruckKey,
      neighborTruckKey: null,
      computeMs,
    },
    {
      id: 'backup-a',
      title: 'Backup A (Detour)',
      subtitle: `Local corridor detour for ${impactedTruckKey}`,
      routes: backupARoutes,
      totalDistanceKm: Number((baseDistKm + backupADeltaKm).toFixed(1)),
      distanceDeltaKm: backupADeltaKm,
      etaDeltaMin: backupAEtaMin,
      fuelDeltaInr: kmToInr(backupADeltaKm),
      riskLevel: 'Medium',
      impactedTruckKey,
      neighborTruckKey: null,
      computeMs,
    },
    {
      id: 'backup-b',
      title: 'Backup B (Split Load / Reassign)',
      subtitle: neighborTruckKey
        ? `Offload ${impactedTruckKey} stop(s) → ${neighborTruckKey}`
        : `Rebalance ${impactedTruckKey} stop sequence`,
      routes: backupBRoutes,
      totalDistanceKm: Number(backupBDistKm.toFixed(1)),
      distanceDeltaKm: backupBDeltaKm,
      etaDeltaMin: backupBEtaMin,
      fuelDeltaInr: kmToInr(backupBDeltaKm),
      riskLevel: 'Low',
      impactedTruckKey,
      neighborTruckKey,
      computeMs,
    },
  ];

  return {
    impactedTruckIndex: impactedIdx,
    neighborTruckIndex: neighborIdx,
    computeMs,
    options,
  };
}
