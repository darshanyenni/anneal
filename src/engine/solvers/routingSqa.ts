import {
  distKm,
  edgeDisruptionPenalty,
  mulberry32,
  nodeDemandWithChaos,
} from '@/engine/scenarios';
import type {
  RoutingSolution,
  ScenarioGraph,
} from '@/types/simulation';

interface RouteEval {
  energy: number;
  totalDistanceKm: number;
  capacityViolations: number;
  fleetUtilizationPct: number;
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

export class RoutingContext {
  readonly n: number;
  readonly vehicleCount: number;
  readonly vehicleCapacity: number;
  readonly costMatrix: Float32Array;
  readonly demands: Float32Array;
  readonly xs: Float32Array;
  readonly ys: Float32Array;

  constructor(graph: ScenarioGraph) {
    this.n = graph.nodes.length;
    this.vehicleCount = Math.max(2, graph.resourceCount);
    this.costMatrix = new Float32Array(this.n * this.n);
    this.demands = new Float32Array(this.n);
    this.xs = new Float32Array(this.n);
    this.ys = new Float32Array(this.n);

    let totalDemand = 0;
    for (let i = 0; i < this.n; i++) {
      const node = graph.nodes[i];
      this.xs[i] = node.x;
      this.ys[i] = node.y;
      const d = node.isDepot ? 0 : nodeDemandWithChaos(node, graph.disruptions);
      this.demands[i] = d;
      totalDemand += d;
    }

    this.vehicleCapacity = Math.max(
      25,
      Math.ceil((totalDemand / this.vehicleCount) * 1.18)
    );

    for (let i = 0; i < this.n; i++) {
      for (let j = i + 1; j < this.n; j++) {
        const base = distKm(this.xs[i], this.ys[i], this.xs[j], this.ys[j]);
        const mult = edgeDisruptionPenalty(
          this.xs[i],
          this.ys[i],
          this.xs[j],
          this.ys[j],
          graph.disruptions
        );
        const c = base * mult;
        this.costMatrix[i * this.n + j] = c;
        this.costMatrix[j * this.n + i] = c;
      }
    }
  }

  cost(a: number, b: number): number {
    return this.costMatrix[a * this.n + b];
  }

  evaluateRoutes(routes: number[][]): RouteEval {
    let totalDistanceKm = 0;
    let capacityPenalty = 0;
    let capacityViolations = 0;
    let activeVehicles = 0;
    let totalLoad = 0;

    for (let r = 0; r < routes.length; r++) {
      const route = routes[r];
      if (route.length === 0) continue;
      activeVehicles++;
      let prev = 0;
      let load = 0;
      for (let k = 0; k < route.length; k++) {
        const nodeId = route[k];
        totalDistanceKm += this.cost(prev, nodeId);
        load += this.demands[nodeId];
        prev = nodeId;
      }
      totalDistanceKm += this.cost(prev, 0);
      totalLoad += load;

      if (load > this.vehicleCapacity) {
        const excess = load - this.vehicleCapacity;
        capacityPenalty += excess * excess * 4.5;
        capacityViolations++;
      }
    }

    const totalCap = Math.max(1, this.vehicleCount * this.vehicleCapacity);
    const fleetUtilizationPct = Math.min(100, (totalLoad / totalCap) * 100);
    const balancePenalty =
      activeVehicles < this.vehicleCount
        ? (this.vehicleCount - activeVehicles) * 15
        : 0;

    return {
      energy: totalDistanceKm + capacityPenalty + balancePenalty,
      totalDistanceKm,
      capacityViolations,
      fleetUtilizationPct,
    };
  }

  countCrossings(routes: number[][]): number {
    const edges: [number, number][] = [];
    for (const r of routes) {
      if (r.length === 0) continue;
      let prev = 0;
      for (let i = 0; i < r.length; i++) {
        edges.push([prev, r[i]]);
        prev = r[i];
      }
      edges.push([prev, 0]);
    }
    let crossings = 0;
    const limit = Math.min(edges.length, 240);
    for (let i = 0; i < limit; i++) {
      const [a, b] = edges[i];
      for (let j = i + 2; j < limit; j++) {
        const [c, d] = edges[j];
        if (a === c || a === d || b === c || b === d) continue;
        if (
          segmentsIntersect(
            this.xs[a],
            this.ys[a],
            this.xs[b],
            this.ys[b],
            this.xs[c],
            this.ys[c],
            this.xs[d],
            this.ys[d]
          )
        ) {
          crossings++;
        }
      }
    }
    return crossings;
  }
}

/**
 * Classical Baseline: Greedy Nearest-Neighbor + capacity-constrained sequential dispatch.
 */
export function solveRoutingClassical(
  graph: ScenarioGraph,
  ctx?: RoutingContext
): { solution: RoutingSolution; energy: number } {
  const c = ctx ?? new RoutingContext(graph);
  const unvisited = new Set<number>();
  for (let i = 1; i < c.n; i++) unvisited.add(i);

  const routes: number[][] = Array.from({ length: c.vehicleCount }, () => []);
  const loads = new Float32Array(c.vehicleCount);

  let vIdx = 0;
  let current = 0;

  while (unvisited.size > 0) {
    let bestNext = -1;
    let bestCost = Infinity;

    for (const candidate of unvisited) {
      const dist = c.cost(current, candidate);
      if (
        loads[vIdx] + c.demands[candidate] <= c.vehicleCapacity &&
        dist < bestCost
      ) {
        bestCost = dist;
        bestNext = candidate;
      }
    }

    if (bestNext !== -1) {
      routes[vIdx].push(bestNext);
      loads[vIdx] += c.demands[bestNext];
      unvisited.delete(bestNext);
      current = bestNext;
    } else if (vIdx < c.vehicleCount - 1) {
      vIdx++;
      current = 0;
    } else {
      let minV = 0;
      for (let v = 1; v < c.vehicleCount; v++) {
        if (loads[v] < loads[minV]) minV = v;
      }
      const next = unvisited.values().next().value as number;
      routes[minV].push(next);
      loads[minV] += c.demands[next];
      unvisited.delete(next);
      current = next;
    }
  }

  const evalRes = c.evaluateRoutes(routes);
  const routeCrossings = c.countCrossings(routes);

  return {
    energy: evalRes.energy,
    solution: {
      kind: 'routing',
      routes,
      replicaGhosts: [],
      totalDistanceKm: evalRes.totalDistanceKm,
      routeCrossings,
      fleetUtilizationPct: evalRes.fleetUtilizationPct,
      capacityViolations: evalRes.capacityViolations,
      vehicleCapacity: c.vehicleCapacity,
    },
  };
}

interface ReplicaState {
  routes: number[][];
  loads: Float32Array;
  energy: number;
}

/**
 * Quantum-Inspired Solver: Simulated Quantum Annealing (SQA) with M Trotter Replicas
 * using O(1) incremental delta evaluations for 60fps responsiveness up to 500 nodes.
 */
export class RoutingSqaSolver {
  private ctx: RoutingContext;
  private rng: () => number;
  private replicas: ReplicaState[] = [];
  private bestRoutes: number[][] = [];
  private bestEnergy = Infinity;
  private trotterSlices: number;

  constructor(graph: ScenarioGraph, trotterSlices: number, initialSeedRoutes?: number[][]) {
    this.ctx = new RoutingContext(graph);
    this.rng = mulberry32(graph.seed + 997);
    this.trotterSlices = trotterSlices;
    this.initReplicas(trotterSlices, initialSeedRoutes);
  }

  private cloneRoutes(routes: number[][]): number[][] {
    return routes.map((r) => r.slice());
  }

  private computeLoads(routes: number[][]): Float32Array {
    const loads = new Float32Array(this.ctx.vehicleCount);
    for (let r = 0; r < routes.length; r++) {
      let s = 0;
      for (let k = 0; k < routes[r].length; k++) {
        s += this.ctx.demands[routes[r][k]];
      }
      loads[r] = s;
    }
    return loads;
  }

  private initReplicas(m: number, seedRoutes?: number[][]) {
    this.trotterSlices = m;
    const base =
      seedRoutes ??
      solveRoutingClassical(
        {
          scenarioId: '',
          seed: 0,
          nodeScale: this.ctx.n,
          resourceCount: this.ctx.vehicleCount,
          nodes: [],
          candidateHubs: [],
          shipments: [],
          docks: [],
          disruptions: [],
        },
        this.ctx
      ).solution.routes;

    this.replicas = [];
    for (let k = 0; k < m; k++) {
      const cloned = this.cloneRoutes(base);
      if (k > 0) {
        this.randomPerturb(cloned, 2 + (k % 3));
      }
      const evalRes = this.ctx.evaluateRoutes(cloned);
      const loads = this.computeLoads(cloned);
      this.replicas.push({ routes: cloned, loads, energy: evalRes.energy });
      if (evalRes.energy < this.bestEnergy) {
        this.bestEnergy = evalRes.energy;
        this.bestRoutes = this.cloneRoutes(cloned);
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
        const cloned = this.cloneRoutes(src.routes);
        this.randomPerturb(cloned, 2);
        const evalRes = this.ctx.evaluateRoutes(cloned);
        this.replicas.push({
          routes: cloned,
          loads: this.computeLoads(cloned),
          energy: evalRes.energy,
        });
      }
    }
    this.trotterSlices = newM;
  }

  updateContext(graph: ScenarioGraph, classicalSeedRoutes?: number[][]) {
    this.ctx = new RoutingContext(graph);
    this.bestEnergy = Infinity;
    for (let k = 0; k < this.replicas.length; k++) {
      const rep = this.replicas[k];
      if (classicalSeedRoutes && k >= Math.floor(this.replicas.length / 2)) {
        const cloned = this.cloneRoutes(classicalSeedRoutes);
        if (k > Math.floor(this.replicas.length / 2)) {
          this.randomPerturb(cloned, 2);
        }
        rep.routes = cloned;
      }
      rep.loads = this.computeLoads(rep.routes);
      rep.energy = this.ctx.evaluateRoutes(rep.routes).energy;
      if (rep.energy < this.bestEnergy) {
        this.bestEnergy = rep.energy;
        this.bestRoutes = this.cloneRoutes(rep.routes);
      }
    }
  }

  private randomPerturb(routes: number[][], moves: number) {
    const vCount = routes.length;
    for (let m = 0; m < moves; m++) {
      const r1 = Math.floor(this.rng() * vCount);
      const r2 = Math.floor(this.rng() * vCount);
      if (routes[r1].length === 0) continue;
      const idx1 = Math.floor(this.rng() * routes[r1].length);
      if (r1 === r2 && routes[r1].length >= 2) {
        const idx2 = Math.floor(this.rng() * routes[r1].length);
        const tmp = routes[r1][idx1];
        routes[r1][idx1] = routes[r1][idx2];
        routes[r1][idx2] = tmp;
      } else if (routes[r2].length > 0) {
        const idx2 = Math.floor(this.rng() * routes[r2].length);
        const tmp = routes[r1][idx1];
        routes[r1][idx1] = routes[r2][idx2];
        routes[r2][idx2] = tmp;
      }
    }
  }

  private loadPenalty(load: number): number {
    if (load <= this.ctx.vehicleCapacity) return 0;
    const ex = load - this.ctx.vehicleCapacity;
    return ex * ex * 4.5;
  }

  step(sweeps: number, gamma: number, temperature: number): {
    energy: number;
    trotterSpread: number;
    solution: RoutingSolution;
  } {
    const M = this.replicas.length;
    const T = Math.max(0.01, temperature);
    const arg = Math.min(3.0, Math.max(0.02, gamma / (M * T + 1e-4)));
    const jPerp = -0.5 * T * Math.log(Math.tanh(arg));

    const movesPerSweep = Math.min(360, Math.max(120, this.ctx.n));
    const vCount = this.ctx.vehicleCount;

    for (let s = 0; s < sweeps; s++) {
      for (let k = 0; k < M; k++) {
        const rep = this.replicas[k];
        const prevRep = this.replicas[(k - 1 + M) % M];
        const nextRep = this.replicas[(k + 1) % M];

        for (let mv = 0; mv < movesPerSweep; mv++) {
          const rType = this.rng();

          if (rType < 0.55) {
            // O(1) Intra-route 2-opt segment reversal
            const rIdx = Math.floor(this.rng() * vCount);
            const route = rep.routes[rIdx];
            const len = route.length;
            if (len < 3) continue;
            const i = Math.floor(this.rng() * (len - 1));
            const j = i + 1 + Math.floor(this.rng() * (len - i - 1));

            const prevNode = i === 0 ? 0 : route[i - 1];
            const nextNode = j === len - 1 ? 0 : route[j + 1];
            const a = route[i];
            const b = route[j];

            const deltaH =
              this.ctx.cost(prevNode, b) +
              this.ctx.cost(a, nextNode) -
              (this.ctx.cost(prevNode, a) + this.ctx.cost(b, nextNode));

            const trotterBias =
              jPerp *
              0.02 *
              ((rep.energy - prevRep.energy) + (rep.energy - nextRep.energy));
            const effDelta = deltaH + Math.min(3, Math.max(-3, trotterBias));

            if (effDelta <= 0 || this.rng() < Math.exp(-effDelta / (T * 0.9))) {
              let l = i;
              let r = j;
              while (l < r) {
                const tmp = route[l];
                route[l] = route[r];
                route[r] = tmp;
                l++;
                r--;
              }
              rep.energy += deltaH;
            }
          } else if (rType < 0.85) {
            // O(1) Inter-route Or-opt relocation
            const r1 = Math.floor(this.rng() * vCount);
            const r2 = Math.floor(this.rng() * vCount);
            const route1 = rep.routes[r1];
            const route2 = rep.routes[r2];
            if (r1 === r2 || route1.length === 0) continue;

            const idx1 = Math.floor(this.rng() * route1.length);
            const node = route1[idx1];
            const demand = this.ctx.demands[node];
            const idx2 = Math.floor(this.rng() * (route2.length + 1));

            const p1 = idx1 === 0 ? 0 : route1[idx1 - 1];
            const n1 = idx1 === route1.length - 1 ? 0 : route1[idx1 + 1];
            const deltaR1 =
              this.ctx.cost(p1, n1) -
              (this.ctx.cost(p1, node) + this.ctx.cost(node, n1));

            const p2 = idx2 === 0 ? 0 : route2[idx2 - 1];
            const n2 = idx2 === route2.length ? 0 : route2[idx2];
            const deltaR2 =
              this.ctx.cost(p2, node) +
              this.ctx.cost(node, n2) -
              this.ctx.cost(p2, n2);

            const oldLoadPen =
              this.loadPenalty(rep.loads[r1]) + this.loadPenalty(rep.loads[r2]);
            const newLoadPen =
              this.loadPenalty(rep.loads[r1] - demand) +
              this.loadPenalty(rep.loads[r2] + demand);

            const deltaH = deltaR1 + deltaR2 + (newLoadPen - oldLoadPen);
            if (deltaH <= 0 || this.rng() < Math.exp(-deltaH / (T * 0.9 + gamma * 0.4))) {
              route1.splice(idx1, 1);
              route2.splice(idx2, 0, node);
              rep.loads[r1] -= demand;
              rep.loads[r2] += demand;
              rep.energy += deltaH;
            }
          } else {
            // O(1) Inter-route swap
            const r1 = Math.floor(this.rng() * vCount);
            const r2 = Math.floor(this.rng() * vCount);
            const route1 = rep.routes[r1];
            const route2 = rep.routes[r2];
            if (r1 === r2 || route1.length === 0 || route2.length === 0) continue;

            const i1 = Math.floor(this.rng() * route1.length);
            const i2 = Math.floor(this.rng() * route2.length);
            const node1 = route1[i1];
            const node2 = route2[i2];
            const d1 = this.ctx.demands[node1];
            const d2 = this.ctx.demands[node2];

            const p1 = i1 === 0 ? 0 : route1[i1 - 1];
            const n1 = i1 === route1.length - 1 ? 0 : route1[i1 + 1];
            const p2 = i2 === 0 ? 0 : route2[i2 - 1];
            const n2 = i2 === route2.length - 1 ? 0 : route2[i2 + 1];

            const deltaR1 =
              this.ctx.cost(p1, node2) +
              this.ctx.cost(node2, n1) -
              (this.ctx.cost(p1, node1) + this.ctx.cost(node1, n1));
            const deltaR2 =
              this.ctx.cost(p2, node1) +
              this.ctx.cost(node1, n2) -
              (this.ctx.cost(p2, node2) + this.ctx.cost(node2, n2));

            const oldLoadPen =
              this.loadPenalty(rep.loads[r1]) + this.loadPenalty(rep.loads[r2]);
            const newLoadPen =
              this.loadPenalty(rep.loads[r1] - d1 + d2) +
              this.loadPenalty(rep.loads[r2] - d2 + d1);

            const deltaH = deltaR1 + deltaR2 + (newLoadPen - oldLoadPen);
            const tunnelProb = gamma > 1.2 ? Math.min(0.05, (gamma - 1.0) * 0.015) : 0;

            if (deltaH <= 0 || this.rng() < Math.exp(-deltaH / (T * 0.9)) + tunnelProb) {
              route1[i1] = node2;
              route2[i2] = node1;
              rep.loads[r1] += d2 - d1;
              rep.loads[r2] += d1 - d2;
              rep.energy += deltaH;
            }
          }
        }

        if (rep.energy < this.bestEnergy) {
          const exact = this.ctx.evaluateRoutes(rep.routes);
          rep.energy = exact.energy;
          if (exact.energy < this.bestEnergy) {
            this.bestEnergy = exact.energy;
            this.bestRoutes = this.cloneRoutes(rep.routes);
          }
        }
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
    const trotterSpread = Math.min(
      1,
      Math.sqrt(varE / Math.max(1, M)) / Math.max(1, meanE * 0.1)
    );

    const bestEval = this.ctx.evaluateRoutes(this.bestRoutes);
    const routeCrossings = this.ctx.countCrossings(this.bestRoutes);
    const replicaGhosts = this.replicas
      .slice(0, 4)
      .map((r) => this.cloneRoutes(r.routes));

    return {
      energy: bestEval.energy,
      trotterSpread,
      solution: {
        kind: 'routing',
        routes: this.cloneRoutes(this.bestRoutes),
        replicaGhosts,
        totalDistanceKm: bestEval.totalDistanceKm,
        routeCrossings,
        fleetUtilizationPct: bestEval.fleetUtilizationPct,
        capacityViolations: bestEval.capacityViolations,
        vehicleCapacity: this.ctx.vehicleCapacity,
      },
    };
  }
}
