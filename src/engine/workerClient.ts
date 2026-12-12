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
  private snapshotListeners = new Set<SnapshotListener>();
  private errorListeners = new Set<ErrorListener>();
  private latestSnapshot: WorkerSnapshot | null = null;
  private currentEpoch = 0;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(
        new URL('../workers/anneal.worker.ts', import.meta.url),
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
    }
    return this.worker;
  }

  private post(cmd: WorkerCommand) {
    this.ensureWorker().postMessage(cmd);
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
}

export const annealWorkerClient = new AnnealWorkerClient();
