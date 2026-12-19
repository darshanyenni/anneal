import { generateScenarioGraph } from '@/engine/scenarios';
import { solveRoutingClassical } from '@/engine/solvers/routingSqa';
import { solveSchedulingClassical } from '@/engine/solvers/schedulingBifurcation';
import { solveWarehouseClassical } from '@/engine/solvers/warehouseSqa';
import type {
  AnnealingParams,
  DisruptionEvent,
  OptimizationDomain,
  ScenarioGraph,
  WorkerCommand,
  WorkerEvent,
  WorkerSnapshot,
} from '@/types/simulation';

type SnapshotListener = (snapshot: WorkerSnapshot) => void;
type ErrorListener = (message: string) => void;

class AnnealWorkerClient {
  private worker: Worker | null = null;
  private syncFallback = false;
  private snapshotListeners = new Set<SnapshotListener>();
  private errorListeners = new Set<ErrorListener>();
  private latestSnapshot: WorkerSnapshot | null = null;
  private currentEpoch = 0;

  private ensureWorker(): Worker | null {
    if (this.syncFallback) return null;
    if (!this.worker) {
      if (typeof Worker === 'undefined') {
        this.syncFallback = true;
        return null;
      }
      try {
        this.worker = new Worker(
          new URL('../workers/optimizer.worker.ts', import.meta.url),
          { type: 'module' }
        );
        this.worker.onmessage = (e: MessageEvent<WorkerEvent>) => {
          const msg = e.data;
          if (msg.type === 'SNAPSHOT') {
            // Discard stale snapshots from superseded scenario epochs
            if (msg.payload.epoch < this.currentEpoch) {
              return;
            }
            this.latestSnapshot = msg.payload;
            for (const listener of this.snapshotListeners) {
              listener(msg.payload);
            }
          } else if (msg.type === 'ERROR') {
            for (const listener of this.errorListeners) {
              listener(msg.payload.message);
            }
          }
        };
        this.worker.onerror = () => {
          this.syncFallback = true;
          this.worker = null;
        };
      } catch {
        this.syncFallback = true;
        return null;
      }
    }
    return this.worker;
  }

  getExecutionMode(): 'worker' | 'sync-fallback' {
    return this.syncFallback ? 'sync-fallback' : 'worker';
  }

  private runSyncFallback(cmd: WorkerCommand) {
    if (cmd.type === 'INIT_SCENARIO') {
      const t0 = performance.now();
      const { epoch, domain, scenarioId, params, disruptions, customGraph } = cmd.payload;
      const g = customGraph
        ? { ...customGraph, resourceCount: params.assetCount, disruptions: disruptions.slice() }
        : generateScenarioGraph(scenarioId, params.nodeScale, params.assetCount, disruptions);
      const cl =
        domain === 'routing'
          ? solveRoutingClassical(g)
          : domain === 'warehouse'
            ? solveWarehouseClassical(g)
            : solveSchedulingClassical(g);
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      const snap: WorkerSnapshot = {
        epoch,
        domain,
        scenarioId,
        graph: g,
        iteration: 1,
        maxIterations: params.iterations,
        elapsedMs: elapsed,
        status: 'idle',
        classicalEnergy: cl.energy,
        quantumEnergy: cl.energy,
        energyReductionPct: 0,
        trotterSpread: 0,
        chaosEvents: [],
        lastRecovery: null,
        oscilloscope: {
          barrierHeight: 0.5,
          classicalWellPos: 0.25,
          quantumStatePos: 0.4,
          tunnelingPulse: 0,
          history: [],
        },
        classicalSolution: cl.solution,
        quantumSolution: cl.solution,
        metrics: { classical: {}, quantum: {} },
        nodeCount: g.nodes.length,
        resourceCount: g.resourceCount,
      };
      this.latestSnapshot = snap;
      for (const listener of this.snapshotListeners) listener(snap);
    }
  }

  private post(cmd: WorkerCommand) {
    const w = this.ensureWorker();
    if (w) {
      w.postMessage(cmd);
    } else {
      this.runSyncFallback(cmd);
    }
  }

  subscribe(onSnapshot: SnapshotListener, onError?: ErrorListener): () => void {
    this.ensureWorker();
    this.snapshotListeners.add(onSnapshot);
    if (onError) this.errorListeners.add(onError);
    if (this.latestSnapshot) {
      onSnapshot(this.latestSnapshot);
    }
    return () => {
      this.snapshotListeners.delete(onSnapshot);
      if (onError) this.errorListeners.delete(onError);
    };
  }

  getLatestSnapshot(): WorkerSnapshot | null {
    return this.latestSnapshot;
  }

  initScenario(
    domain: OptimizationDomain,
    scenarioId: string,
    params: AnnealingParams,
    disruptions: DisruptionEvent[],
    customGraph?: ScenarioGraph | null
  ): number {
    this.currentEpoch += 1;
    this.post({
      type: 'INIT_SCENARIO',
      payload: {
        epoch: this.currentEpoch,
        domain,
        scenarioId,
        params,
        disruptions,
        customGraph,
      },
    });
    return this.currentEpoch;
  }

  start() {
    this.post({ type: 'START' });
  }

  pause() {
    this.post({ type: 'PAUSE' });
  }

  step(steps = 10) {
    this.post({ type: 'STEP', payload: { steps } });
  }

  reset() {
    this.post({ type: 'RESET' });
  }

  updateParams(patch: Partial<AnnealingParams>) {
    this.post({ type: 'UPDATE_PARAMS', payload: patch });
  }

  injectDisruption(disruption: DisruptionEvent) {
    this.post({ type: 'INJECT_DISRUPTION', payload: disruption });
  }

  removeDisruption(id: string) {
    this.post({ type: 'REMOVE_DISRUPTION', payload: { id } });
  }

  clearDisruptions() {
    this.post({ type: 'CLEAR_DISRUPTIONS' });
  }

  applyRouteOverride(routes: number[][], totalDistanceKm: number) {
    this.post({
      type: 'APPLY_ROUTE_OVERRIDE',
      payload: { routes, totalDistanceKm },
    });
  }

  autoResolveDocks() {
    this.post({ type: 'AUTO_RESOLVE_DOCKS' });
  }
}

export const annealWorkerClient = new AnnealWorkerClient();
