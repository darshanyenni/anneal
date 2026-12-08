import {
  distKm,
  isHubDisabled,
  mulberry32,
  nodeDemandWithChaos,
} from '@/engine/scenarios';
import type { ScenarioGraph, WarehouseSolution } from '@/types/simulation';

export class WarehouseContext {
  readonly n: number; // customers (excluding depot 0)
  readonly hCount: number;
  readonly pHubs: number;
  readonly distMatrix: Float32Array; // n * hCount
  readonly nodeDemands: Float32Array;
  readonly hubCaps: Float32Array;
  readonly hubDisabled: Uint8Array;

  constructor(graph: ScenarioGraph) {
    this.n = graph.nodes.length;
    this.hCount = graph.candidateHubs.length;
    this.pHubs = Math.min(this.hCount, Math.max(2, Math.round(graph.resourceCount * 0.75)));
    this.distMatrix = new Float32Array(this.n * this.hCount);
    this.nodeDemands = new Float32Array(this.n);
    this.hubCaps = new Float32Array(this.hCount);
    this.hubDisabled = new Uint8Array(this.hCount);

    for (let i = 0; i < this.n; i++) {
      this.nodeDemands[i] = graph.nodes[i].isDepot
        ? 0
        : nodeDemandWithChaos(graph.nodes[i], graph.disruptions);
    }

    let enabledCount = 0;
    for (let h = 0; h < this.hCount; h++) {
      const hub = graph.candidateHubs[h];
      this.hubCaps[h] = hub.capacity;
      const disabled = isHubDisabled(hub, graph.disruptions);
      this.hubDisabled[h] = disabled ? 1 : 0;
      if (!disabled) enabledCount++;
    }
    if (enabledCount < this.pHubs && enabledCount > 0) {
      this.pHubs = enabledCount;
    }

    for (let i = 0; i < this.n; i++) {
      const nx = graph.nodes[i].x;
      const ny = graph.nodes[i].y;
      for (let h = 0; h < this.hCount; h++) {
        const hub = graph.candidateHubs[h];
        this.distMatrix[i * this.hCount + h] = distKm(nx, ny, hub.x, hub.y);
      }
    }
  }

  dist(nodeId: number, hubId: number): number {
    return this.distMatrix[nodeId * this.hCount + hubId];
  }

  evaluate(activeHubMask: Uint8Array): {
    energy: number;
    solution: WarehouseSolution;
  } {
    const activeHubIds: number[] = [];
    for (let h = 0; h < this.hCount; h++) {
      if (activeHubMask[h] && !this.hubDisabled[h]) activeHubIds.push(h);
    }
    if (activeHubIds.length === 0) {
      for (let h = 0; h < this.hCount; h++) {
        if (!this.hubDisabled[h]) {
          activeHubIds.push(h);
          break;
        }
      }
    }

    const assignments = new Array<number>(this.n).fill(activeHubIds[0] ?? 0);
    const hubLoads: Record<number, number> = {};
    const hubCapacities: Record<number, number> = {};
    for (const h of activeHubIds) {
      hubLoads[h] = 0;
      hubCapacities[h] = this.hubCaps[h];
    }

    let weightedDist = 0;
    let totalDist = 0;
    let totalDemand = 0;
    let slaCount = 0;

    for (let i = 1; i < this.n; i++) {
      const d = this.nodeDemands[i];
      let bestH = activeHubIds[0];
      let bestScore = Infinity;
      let bestRawDist = Infinity;

      for (let k = 0; k < activeHubIds.length; k++) {
        const h = activeHubIds[k];
        const rawD = this.dist(i, h);
        const loadRatio = hubLoads[h] / Math.max(1, this.hubCaps[h]);
        // Soft capacity-aware assignment during evaluation
        const score = rawD * (loadRatio > 0.98 ? 1.85 : 1.0);
        if (score < bestScore) {
          bestScore = score;
          bestH = h;
          bestRawDist = rawD;
        }
      }

      assignments[i] = bestH;
      hubLoads[bestH] += d;
      weightedDist += d * bestRawDist;
      totalDist += bestRawDist;
      totalDemand += d;
      if (bestRawDist <= 220) slaCount++;
    }

    let capPenalty = 0;
    let maxHubLoadPct = 0;
    const loadPcts: number[] = [];

    for (const h of activeHubIds) {
      const load = hubLoads[h];
      const cap = Math.max(1, this.hubCaps[h]);
      const pct = (load / cap) * 100;
      loadPcts.push(pct);
      if (pct > maxHubLoadPct) maxHubLoadPct = pct;
      if (load > cap) {
        const ex = load - cap;
        capPenalty += ex * 12.5;
      }
    }

    const meanPct =
      loadPcts.reduce((a, b) => a + b, 0) / Math.max(1, loadPcts.length);
    const loadVariance =
      loadPcts.reduce((a, b) => a + (b - meanPct) * (b - meanPct), 0) /
      Math.max(1, loadPcts.length);

    const avgFulfillmentRadiusKm = totalDist / Math.max(1, this.n - 1);
    const slaCoveragePct = (slaCount / Math.max(1, this.n - 1)) * 100;
    const energy =
      weightedDist / Math.max(1, totalDemand) * 20 +
      capPenalty +
      loadVariance * 0.65;

    return {
      energy,
      solution: {
        kind: 'warehouse',
        activeHubIds,
        assignments,
        hubLoads,
        hubCapacities,
        ghostHubIds: [],
        avgFulfillmentRadiusKm,
        maxHubLoadPct,
        loadVariance,
        slaCoveragePct,
      },
    };
  }
}

/**
 * Classical Baseline: Greedy k-center / high-demand seeding without capacity balancing.
 */
export function solveWarehouseClassical(
  graph: ScenarioGraph,
  ctx?: WarehouseContext
): { solution: WarehouseSolution; energy: number } {
  const c = ctx ?? new WarehouseContext(graph);
  const mask = new Uint8Array(c.hCount);
  const selected: number[] = [];

  // Pick first enabled hub near highest demand node
  for (let h = 0; h < c.hCount; h++) {
    if (!c.hubDisabled[h]) {
      mask[h] = 1;
      selected.push(h);
      break;
    }
  }

  // Greedy k-center farthest-first
  while (selected.length < c.pHubs) {
    let farthestH = -1;
    let bestMinDist = -1;
    for (let h = 0; h < c.hCount; h++) {
      if (mask[h] || c.hubDisabled[h]) continue;
      let minD = Infinity;
      for (const s of selected) {
        const d = distKm(
          graph.candidateHubs[h].x,
          graph.candidateHubs[h].y,
          graph.candidateHubs[s].x,
          graph.candidateHubs[s].y
        );
        if (d < minD) minD = d;
      }
      if (minD > bestMinDist) {
        bestMinDist = minD;
        farthestH = h;
      }
    }
    if (farthestH === -1) break;
    mask[farthestH] = 1;
    selected.push(farthestH);
  }

  return c.evaluate(mask);
}

interface HubReplica {
  mask: Uint8Array;
  energy: number;
}

/**
 * Quantum-Inspired Solver: SQA over binary hub activation vectors y_j ∈ {0,1}.
 */
export class WarehouseSqaSolver {
  private ctx: WarehouseContext;
  private rng: () => number;
  private replicas: HubReplica[] = [];
  private bestMask: Uint8Array;
  private bestEnergy = Infinity;
  private trotterSlices: number;

  constructor(graph: ScenarioGraph, trotterSlices: number) {
    this.ctx = new WarehouseContext(graph);
    this.rng = mulberry32(graph.seed + 2029);
    this.trotterSlices = trotterSlices;
    this.bestMask = new Uint8Array(this.ctx.hCount);
    this.initReplicas(trotterSlices);
  }

  private initReplicas(m: number) {
    this.trotterSlices = m;
    this.replicas = [];
    for (let k = 0; k < m; k++) {
      const mask = new Uint8Array(this.ctx.hCount);
      const candidates: number[] = [];
      for (let h = 0; h < this.ctx.hCount; h++) {
        if (!this.ctx.hubDisabled[h]) candidates.push(h);
      }
      // Shuffle candidates
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        const tmp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = tmp;
      }
      for (let i = 0; i < Math.min(this.ctx.pHubs, candidates.length); i++) {
        mask[candidates[i]] = 1;
      }
      const ev = this.ctx.evaluate(mask);
      this.replicas.push({ mask, energy: ev.energy });
      if (ev.energy < this.bestEnergy) {
        this.bestEnergy = ev.energy;
        this.bestMask = mask.slice();
      }
    }
  }

  setTrotterSlices(newM: number) {
    if (newM === this.trotterSlices) return;
    if (newM < this.trotterSlices) {
      this.replicas = this.replicas.slice(0, newM);
    } else {
      while (this.replicas.length < newM) {
        const src = this.replicas[this.replicas.length % Math.max(1, this.replicas.length)];
        const mask = src.mask.slice();
        const ev = this.ctx.evaluate(mask);
        this.replicas.push({ mask, energy: ev.energy });
      }
    }
    this.trotterSlices = newM;
  }

  updateContext(graph: ScenarioGraph) {
    this.ctx = new WarehouseContext(graph);
    this.bestEnergy = Infinity;
    for (const rep of this.replicas) {
      // Ensure disabled hubs are closed and replaced
      let openCount = 0;
      for (let h = 0; h < this.ctx.hCount; h++) {
        if (this.ctx.hubDisabled[h]) rep.mask[h] = 0;
        if (rep.mask[h]) openCount++;
      }
      for (let h = 0; h < this.ctx.hCount && openCount < this.ctx.pHubs; h++) {
        if (!rep.mask[h] && !this.ctx.hubDisabled[h]) {
          rep.mask[h] = 1;
          openCount++;
        }
      }
      rep.energy = this.ctx.evaluate(rep.mask).energy;
      if (rep.energy < this.bestEnergy) {
        this.bestEnergy = rep.energy;
        this.bestMask = rep.mask.slice();
      }
    }
  }

  step(sweeps: number, gamma: number, temperature: number): {
    energy: number;
    trotterSpread: number;
    solution: WarehouseSolution;
  } {
    const M = this.replicas.length;
    const T = Math.max(0.01, temperature);
    const arg = Math.min(3.0, Math.max(0.02, gamma / (M * T + 1e-4)));
    const jPerp = -0.5 * T * Math.log(Math.tanh(arg));

    for (let s = 0; s < sweeps; s++) {
      for (let k = 0; k < M; k++) {
        const rep = this.replicas[k];
        const prev = this.replicas[(k - 1 + M) % M];
        const next = this.replicas[(k + 1) % M];

        const openHubs: number[] = [];
        const closedHubs: number[] = [];
        for (let h = 0; h < this.ctx.hCount; h++) {
          if (this.ctx.hubDisabled[h]) continue;
          if (rep.mask[h]) openHubs.push(h);
          else closedHubs.push(h);
        }
        if (openHubs.length === 0 || closedHubs.length === 0) continue;

        const closeH = openHubs[Math.floor(this.rng() * openHubs.length)];
        const openH = closedHubs[Math.floor(this.rng() * closedHubs.length)];

        rep.mask[closeH] = 0;
        rep.mask[openH] = 1;

        const ev = this.ctx.evaluate(rep.mask);
        const deltaH = ev.energy - rep.energy;
        const replicaAgree =
          (prev.mask[openH] + next.mask[openH] - prev.mask[closeH] - next.mask[closeH]) *
          jPerp *
          2.5;
        const effDelta = deltaH - replicaAgree;

        const tunnelBoost = gamma > 1.2 ? (gamma - 1.0) * 0.04 : 0;
        if (effDelta <= 0 || this.rng() < Math.exp(-effDelta / (T * 24)) + tunnelBoost) {
          rep.energy = ev.energy;
          if (ev.energy < this.bestEnergy) {
            this.bestEnergy = ev.energy;
            this.bestMask = rep.mask.slice();
          }
        } else {
          rep.mask[closeH] = 1;
          rep.mask[openH] = 0;
        }
      }
    }

    // Collect ghost hub IDs that appear in replicas but not in bestMask
    const ghostSet = new Set<number>();
    for (const r of this.replicas) {
      for (let h = 0; h < this.ctx.hCount; h++) {
        if (r.mask[h] && !this.bestMask[h]) ghostSet.add(h);
      }
    }

    let meanE = 0;
    for (const r of this.replicas) meanE += r.energy;
    meanE /= Math.max(1, M);
    let varE = 0;
    for (const r of this.replicas) {
      const diff = r.energy - meanE;
      varE += diff * diff;
    }
    const trotterSpread = Math.min(1, Math.sqrt(varE / Math.max(1, M)) / Math.max(1, meanE * 0.1));

    const bestEval = this.ctx.evaluate(this.bestMask);
    bestEval.solution.ghostHubIds = Array.from(ghostSet).slice(0, 8);

    return {
      energy: bestEval.energy,
      trotterSpread,
      solution: bestEval.solution,
    };
  }
}
