import { generateScenarioGraph } from '@/engine/scenarios';
import {
  RoutingSqaSolver,
  solveRoutingClassical,
} from '@/engine/solvers/routingSqa';
import {
  SchedulingBifurcationSolver,
  solveSchedulingClassical,
} from '@/engine/solvers/schedulingBifurcation';
import {
  WarehouseSqaSolver,
  solveWarehouseClassical,
} from '@/engine/solvers/warehouseSqa';
import type {
  AnnealingParams,
  BenchmarkPointResult,
  DisruptionEvent,
  DomainMetricsComparison,
  DomainSolution,
  OptimizationDomain,
  OscilloscopePoint,
  ScenarioGraph,
  ShockRecoveryMetrics,
  SimulationStatus,
  WorkerCommand,
  WorkerEvent,
  WorkerSnapshot,
} from '@/types/simulation';

let epoch = 0;
let domain: OptimizationDomain = 'routing';
let scenarioId = 'deccan-monsoon';
let params: AnnealingParams = {
  gamma: 2.4,
  temperature: 0.45,
  trotterSlices: 8,
  iterations: 250,
  nodeScale: 180,
  assetCount: 14,
};
let disruptions: DisruptionEvent[] = [];
let graph: ScenarioGraph | null = null;

let routingSolver: RoutingSqaSolver | null = null;
let warehouseSolver: WarehouseSqaSolver | null = null;
let schedulingSolver: SchedulingBifurcationSolver | null = null;

let classicalEnergy = 0;
let classicalSolution: DomainSolution;
let quantumEnergy = 0;
let quantumSolution: DomainSolution;
let trotterSpread = 1;

let iteration = 0;
let maxIterations = 250;
let status: SimulationStatus = 'idle';
let startTimeMs = 0;
let accumulatedMs = 0;
let timerId: ReturnType<typeof setTimeout> | null = null;
let warmStartPulseUntil = 0;
let history: OscilloscopePoint[] = [];
let chaosEvents: number[] = [];
let lastRecovery: ShockRecoveryMetrics | null = null;
let recoveryStartMs = 0;

function emit(event: WorkerEvent) {
  self.postMessage(event);
}

function buildMetrics(
  cSol: DomainSolution,
  qSol: DomainSolution
): DomainMetricsComparison {
  if (cSol.kind === 'routing' && qSol.kind === 'routing') {
    return {
      classical: {
        distanceKm: cSol.totalDistanceKm,
        fleetUtilizationPct: cSol.fleetUtilizationPct,
        routeCrossings: cSol.routeCrossings,
        capacityViolations: cSol.capacityViolations,
      },
      quantum: {
        distanceKm: qSol.totalDistanceKm,
        fleetUtilizationPct: qSol.fleetUtilizationPct,
        routeCrossings: qSol.routeCrossings,
        capacityViolations: qSol.capacityViolations,
      },
    };
  }
  if (cSol.kind === 'warehouse' && qSol.kind === 'warehouse') {
    return {
      classical: {
        avgFulfillmentRadiusKm: cSol.avgFulfillmentRadiusKm,
        loadVariance: cSol.loadVariance,
        maxHubLoadPct: cSol.maxHubLoadPct,
        slaCoveragePct: cSol.slaCoveragePct,
      },
      quantum: {
        avgFulfillmentRadiusKm: qSol.avgFulfillmentRadiusKm,
        loadVariance: qSol.loadVariance,
        maxHubLoadPct: qSol.maxHubLoadPct,
        slaCoveragePct: qSol.slaCoveragePct,
      },
    };
  }
  if (cSol.kind === 'scheduling' && qSol.kind === 'scheduling') {
    return {
      classical: {
        makespanHours: cSol.makespanHours,
        dockConflicts: cSol.dockConflicts,
        onTimeRatePct: cSol.onTimeRatePct,
        dockUtilizationPct: cSol.dockUtilizationPct,
      },
      quantum: {
        makespanHours: qSol.makespanHours,
        dockConflicts: qSol.dockConflicts,
        onTimeRatePct: qSol.onTimeRatePct,
        dockUtilizationPct: qSol.dockUtilizationPct,
      },
    };
  }
  return { classical: {}, quantum: {} };
}

function emitSnapshot() {
  if (!graph || !classicalSolution || !quantumSolution) return;
  const elapsedMs =
    status === 'annealing'
      ? accumulatedMs + (performance.now() - startTimeMs)
      : accumulatedMs;
  const energyReductionPct =
    classicalEnergy > 0
      ? Math.max(0, ((classicalEnergy - quantumEnergy) / classicalEnergy) * 100)
      : 0;

  const progress = Math.min(1, iteration / Math.max(1, maxIterations));
  const effGamma =
    Date.now() < warmStartPulseUntil
      ? Math.min(4.0, params.gamma + 1.4)
      : params.gamma * (1 - progress * 0.72);

  const quantumPos = Math.min(1, energyReductionPct / 30);

  if (
    history.length === 0 ||
    history[history.length - 1].step !== iteration
  ) {
    history.push({
      step: iteration,
      classicalE: classicalEnergy,
      quantumE: quantumEnergy,
      gamma: effGamma,
      temp: params.temperature,
    });
    if (history.length > 120) {
      history.shift();
    }
  }

  const snapshot: WorkerSnapshot = {
    epoch,
    domain,
    scenarioId,
    graph,
    iteration,
    maxIterations,
    elapsedMs: Math.max(0, elapsedMs),
    status,
    classicalEnergy,
    quantumEnergy,
    energyReductionPct,
    trotterSpread,
    chaosEvents: chaosEvents.slice(),
    lastRecovery,
    oscilloscope: {
      barrierHeight: Math.max(0.15, 1.0 - effGamma * 0.18),
      classicalWellPos: 0.25,
      quantumStatePos: 0.25 + quantumPos * 0.5,
      tunnelingPulse: status === 'annealing' ? effGamma / 4.0 : 0,
      history: history.slice(),
    },
    classicalSolution,
    quantumSolution,
    metrics: buildMetrics(classicalSolution, quantumSolution),
    nodeCount: graph.nodes.length,
    resourceCount: graph.resourceCount,
  };

  emit({ type: 'SNAPSHOT', payload: snapshot });
}

function stopLoop() {
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }
}

function initScenario(
  nextEpoch: number,
  nextDomain: OptimizationDomain,
  nextScenarioId: string,
  nextParams: AnnealingParams,
  nextDisruptions: DisruptionEvent[],
  customGraph?: ScenarioGraph | null
) {
  stopLoop();
  const tInit = performance.now();
  epoch = nextEpoch;
  domain = nextDomain;
  scenarioId = nextScenarioId;
  params = { ...nextParams };
  disruptions = nextDisruptions.slice();
  maxIterations = params.iterations || 250;
  iteration = 0;
  accumulatedMs = 0;
  status = disruptions.length > 0 ? 'disrupted' : 'idle';
  history = [];
  chaosEvents = [];
  lastRecovery = null;

  graph = customGraph
    ? {
        ...customGraph,
        resourceCount: params.assetCount,
        disruptions: disruptions.slice(),
      }
    : generateScenarioGraph(
        scenarioId,
        params.nodeScale,
        params.assetCount,
        disruptions
      );

  routingSolver = null;
  warehouseSolver = null;
  schedulingSolver = null;

  if (domain === 'routing') {
    const cl = solveRoutingClassical(graph);
    classicalEnergy = cl.energy;
    classicalSolution = cl.solution;
    routingSolver = new RoutingSqaSolver(
      graph,
      params.trotterSlices,
      cl.solution.routes
    );
    const initQ = routingSolver.step(0, params.gamma, params.temperature);
    quantumEnergy = initQ.energy;
    quantumSolution = initQ.solution;
    trotterSpread = initQ.trotterSpread;
  } else if (domain === 'warehouse') {
    const cl = solveWarehouseClassical(graph);
    classicalEnergy = cl.energy;
    classicalSolution = cl.solution;
    warehouseSolver = new WarehouseSqaSolver(graph, params.trotterSlices);
    const initQ = warehouseSolver.step(0, params.gamma, params.temperature);
    quantumEnergy = initQ.energy;
    quantumSolution = initQ.solution;
    trotterSpread = initQ.trotterSpread;
  } else {
    const cl = solveSchedulingClassical(graph);
    classicalEnergy = cl.energy;
    classicalSolution = cl.solution;
    schedulingSolver = new SchedulingBifurcationSolver(graph);
    const initQ = schedulingSolver.step(0, params.gamma, params.temperature, maxIterations);
    quantumEnergy = initQ.energy;
    quantumSolution = initQ.solution;
    trotterSpread = initQ.trotterSpread;
  }

  accumulatedMs = Math.max(1, Math.round(performance.now() - tInit));
  emitSnapshot();
}

function runSweeps(sweepBudget: number) {
  if (!graph) return;

  const progress = Math.min(1, iteration / Math.max(1, maxIterations));
  const isWarmPulse = Date.now() < warmStartPulseUntil;
  const effGamma = isWarmPulse
    ? Math.min(4.0, params.gamma + 1.5)
    : Math.max(0.05, params.gamma * (1 - progress * 0.78));
  const effTemp = Math.max(0.01, params.temperature * (1 - progress * 0.65));

  if (domain === 'routing' && routingSolver) {
    const res = routingSolver.step(sweepBudget, effGamma, effTemp);
    quantumEnergy = res.energy;
    quantumSolution = res.solution;
    trotterSpread = res.trotterSpread;
  } else if (domain === 'warehouse' && warehouseSolver) {
    const res = warehouseSolver.step(sweepBudget, effGamma, effTemp);
    quantumEnergy = res.energy;
    quantumSolution = res.solution;
    trotterSpread = res.trotterSpread;
  } else if (domain === 'scheduling' && schedulingSolver) {
    const res = schedulingSolver.step(sweepBudget, effGamma, effTemp, maxIterations);
    quantumEnergy = res.energy;
    quantumSolution = res.solution;
    trotterSpread = res.trotterSpread;
  }
}

function tickLoop() {
  if (status !== 'annealing') return;
  const tickStart = performance.now();
  const frameBudgetMs = 14;
  let sweepsDone = 0;

  while (
    iteration < maxIterations &&
    performance.now() - tickStart < frameBudgetMs &&
    sweepsDone < 8
  ) {
    runSweeps(1);
    iteration++;
    sweepsDone++;
  }

  if (iteration >= maxIterations) {
    accumulatedMs += Math.max(0, performance.now() - startTimeMs);
    status = 'converged';
    if (lastRecovery && recoveryStartMs > 0) {
      lastRecovery = {
        ...lastRecovery,
        recoveryMs: Math.max(1, Math.round(performance.now() - recoveryStartMs)),
        postRecoveryEnergy: quantumEnergy,
      };
      recoveryStartMs = 0;
    }
    stopLoop();
    emitSnapshot();
    return;
  }

  emitSnapshot();
  timerId = setTimeout(tickLoop, 36);
}

function handleDisruptionChange(
  nextDisruptions: DisruptionEvent[],
  injectedEvent?: DisruptionEvent
) {
  const prevClassicalE = classicalEnergy;
  const prevQuantumE = quantumEnergy;
  disruptions = nextDisruptions;
  if (!graph) return;
  graph = { ...graph, disruptions };

  if (domain === 'routing') {
    const cl = solveRoutingClassical(graph);
    classicalEnergy = cl.energy;
    classicalSolution = cl.solution;
    routingSolver?.updateContext(graph, cl.solution.routes);
  } else if (domain === 'warehouse') {
    const cl = solveWarehouseClassical(graph);
    classicalEnergy = cl.energy;
    classicalSolution = cl.solution;
    warehouseSolver?.updateContext(graph);
  } else {
    const cl = solveSchedulingClassical(graph);
    classicalEnergy = cl.energy;
    classicalSolution = cl.solution;
    schedulingSolver?.updateContext(graph);
  }

  if (injectedEvent) {
    chaosEvents.push(iteration);
    const spikePct =
      prevClassicalE > 0
        ? Math.max(0, ((classicalEnergy - prevClassicalE) / prevClassicalE) * 100)
        : 0;
    recoveryStartMs = performance.now();
    lastRecovery = {
      disruptionType: injectedEvent.type,
      classicalSpikePct: spikePct,
      recoveryMs: 0,
      preDisruptionEnergy: prevQuantumE,
      postRecoveryEnergy: quantumEnergy,
    };
  }

  // Trigger warm-start re-anneal if disruptions were injected
  if (disruptions.length > 0 && injectedEvent) {
    warmStartPulseUntil = Date.now() + 750;
    maxIterations = iteration + 45;
    if (status !== 'annealing') {
      status = 'annealing';
      startTimeMs = performance.now();
      stopLoop();
      tickLoop();
      return;
    }
  } else if (disruptions.length === 0) {
    lastRecovery = null;
    if (status === 'disrupted') status = 'idle';
  }

  emitSnapshot();
}

function runBenchmarkPoint(payload: {
  domain: OptimizationDomain;
  scenarioId: string;
  nodeScale: number;
  assetCount: number;
  params: AnnealingParams;
}) {
  const t0 = performance.now();
  const bGraph = generateScenarioGraph(
    payload.scenarioId,
    payload.nodeScale,
    payload.assetCount,
    []
  );
  const sweeps = 65;
  let cEnergy = 0;
  let qEnergy = 0;
  let primaryKpiDelta = '';

  if (payload.domain === 'routing') {
    const cl = solveRoutingClassical(bGraph);
    cEnergy = cl.energy;
    const solver = new RoutingSqaSolver(
      bGraph,
      payload.params.trotterSlices,
      cl.solution.routes
    );
    const qRes = solver.step(sweeps, payload.params.gamma * 0.65, payload.params.temperature * 0.7);
    qEnergy = qRes.energy;
    const distDiff = cl.solution.totalDistanceKm - qRes.solution.totalDistanceKm;
    primaryKpiDelta = `-${Math.max(0, distDiff).toFixed(0)} km`;
  } else if (payload.domain === 'warehouse') {
    const cl = solveWarehouseClassical(bGraph);
    cEnergy = cl.energy;
    const solver = new WarehouseSqaSolver(bGraph, payload.params.trotterSlices);
    const qRes = solver.step(sweeps, payload.params.gamma * 0.65, payload.params.temperature * 0.7);
    qEnergy = qRes.energy;
    const varDiff = cl.solution.loadVariance - qRes.solution.loadVariance;
    primaryKpiDelta = `-${Math.max(0, varDiff).toFixed(0)} σ²`;
  } else {
    const cl = solveSchedulingClassical(bGraph);
    cEnergy = cl.energy;
    const solver = new SchedulingBifurcationSolver(bGraph);
    const qRes = solver.step(sweeps, payload.params.gamma * 0.65, payload.params.temperature * 0.7, sweeps);
    qEnergy = qRes.energy;
    const confDiff = cl.solution.dockConflicts - qRes.solution.dockConflicts;
    primaryKpiDelta = `-${Math.max(0, confDiff)} conflicts`;
  }

  const solveTimeMs = Math.max(1, Math.round(performance.now() - t0));
  const energyGainPct =
    cEnergy > 0 ? Math.max(0, ((cEnergy - qEnergy) / cEnergy) * 100) : 0;

  const result: BenchmarkPointResult = {
    nodeScale: payload.nodeScale,
    classicalEnergy: cEnergy,
    quantumEnergy: qEnergy,
    energyGainPct,
    solveTimeMs,
    primaryKpiDelta,
  };
  emit({ type: 'BENCHMARK_RESULT', payload: result });
}

self.onmessage = (e: MessageEvent<WorkerCommand>) => {
  const cmd = e.data;
  try {
    switch (cmd.type) {
      case 'INIT_SCENARIO':
        initScenario(
          cmd.payload.epoch,
          cmd.payload.domain,
          cmd.payload.scenarioId,
          cmd.payload.params,
          cmd.payload.disruptions,
          cmd.payload.customGraph
        );
        break;

      case 'START':
        if (status === 'converged') {
          // Extend iterations for another anneal pass if already converged
          maxIterations = iteration + 120;
        }
        if (status !== 'annealing') {
          status = 'annealing';
          startTimeMs = performance.now();
          stopLoop();
          tickLoop();
        }
        break;

      case 'PAUSE':
        if (status === 'annealing') {
          accumulatedMs += performance.now() - startTimeMs;
          status = 'idle';
          stopLoop();
          emitSnapshot();
        }
        break;

      case 'STEP': {
        stopLoop();
        const steps = cmd.payload?.steps ?? 10;
        if (iteration + steps > maxIterations) {
          maxIterations = iteration + steps;
        }
        const t0 = performance.now();
        runSweeps(steps);
        iteration += steps;
        accumulatedMs += performance.now() - t0;
        status = iteration >= maxIterations ? 'converged' : 'idle';
        emitSnapshot();
        break;
      }

      case 'RESET':
        initScenario(epoch, domain, scenarioId, params, []);
        break;

      case 'UPDATE_PARAMS': {
        params = { ...params, ...cmd.payload };
        if (cmd.payload.trotterSlices) {
          routingSolver?.setTrotterSlices(cmd.payload.trotterSlices);
          warehouseSolver?.setTrotterSlices(cmd.payload.trotterSlices);
        }
        break;
      }

      case 'INJECT_DISRUPTION':
        handleDisruptionChange([...disruptions, cmd.payload], cmd.payload);
        break;

      case 'REMOVE_DISRUPTION':
        handleDisruptionChange(
          disruptions.filter((d) => d.id !== cmd.payload.id)
        );
        break;

      case 'CLEAR_DISRUPTIONS':
        handleDisruptionChange([]);
        break;

      case 'APPLY_ROUTE_OVERRIDE': {
        if (quantumSolution.kind === 'routing' && graph) {
          const t0 = performance.now();
          const cap = quantumSolution.vehicleCapacity ?? 120;
          const nextRoutes = cmd.payload.routes.map((r) => r.slice());
          let violations = 0;
          let totalLoad = 0;
          let activeVehicles = 0;
          for (const r of nextRoutes) {
            if (r.length > 0) activeVehicles += 1;
            const load = r.reduce((s, nid) => s + (graph!.nodes[nid]?.demand ?? 0), 0);
            totalLoad += load;
            if (load > cap) violations += 1;
          }
          const denom = Math.max(1, nextRoutes.length * cap);
          const utilPct = Math.min(100, (totalLoad / denom) * 100);
          quantumSolution = {
            ...quantumSolution,
            routes: nextRoutes,
            totalDistanceKm: cmd.payload.totalDistanceKm,
            capacityViolations: violations,
            fleetUtilizationPct: activeVehicles > 0 ? utilPct : 0,
          };
          quantumEnergy = Math.max(1, cmd.payload.totalDistanceKm + violations * 40);
          accumulatedMs = Math.max(1, Math.round(performance.now() - t0));
          emitSnapshot();
        }
        break;
      }

      case 'AUTO_RESOLVE_DOCKS': {
        if (quantumSolution.kind === 'scheduling' && graph) {
          const t0 = performance.now();
          const dockCount = Math.max(1, graph.docks.length || 8);
          const sorted = quantumSolution.blocks
            .map((b) => ({ ...b }))
            .sort((a, b) => a.startSlot - b.startSlot || a.shipmentId - b.shipmentId);

          const dockIntervals: Array<Array<{ start: number; end: number }>> = Array.from(
            { length: dockCount },
            () => []
          );
          const resolvedBlocks = sorted.map((blk) => {
            const dur = Math.max(1, blk.endSlot - blk.startSlot);
            let chosenDock = blk.dockId % dockCount;
            let chosenStart = blk.startSlot;
            let placed = false;

            // Try keeping start slot on any free dock first
            for (let offset = 0; offset < dockCount; offset++) {
              const d = (blk.dockId + offset) % dockCount;
              const clash = dockIntervals[d].some(
                (iv) => chosenStart < iv.end && chosenStart + dur > iv.start
              );
              if (!clash) {
                chosenDock = d;
                placed = true;
                break;
              }
            }

            // Otherwise shift to earliest non-overlapping slot across docks
            if (!placed) {
              let bestStart = 999;
              let bestDock = 0;
              for (let d = 0; d < dockCount; d++) {
                let candidate = blk.startSlot;
                const ivs = dockIntervals[d].slice().sort((a, b) => a.start - b.start);
                for (const iv of ivs) {
                  if (candidate < iv.end && candidate + dur > iv.start) {
                    candidate = iv.end;
                  }
                }
                if (candidate < bestStart) {
                  bestStart = candidate;
                  bestDock = d;
                }
              }
              chosenDock = bestDock;
              chosenStart = bestStart;
            }

            dockIntervals[chosenDock].push({
              start: chosenStart,
              end: chosenStart + dur,
            });

            return {
              ...blk,
              dockId: chosenDock,
              startSlot: chosenStart,
              endSlot: chosenStart + dur,
              hasConflict: false,
            };
          });

          const maxEndSlot = resolvedBlocks.reduce((m, b) => Math.max(m, b.endSlot), 1);
          const totalBusySlots = resolvedBlocks.reduce(
            (s, b) => s + Math.max(1, b.endSlot - b.startSlot),
            0
          );
          const tardyCount = resolvedBlocks.filter((b) => b.isTardy).length;
          const onTimePct =
            resolvedBlocks.length > 0
              ? ((resolvedBlocks.length - tardyCount) / resolvedBlocks.length) * 100
              : 100;

          quantumSolution = {
            ...quantumSolution,
            blocks: resolvedBlocks,
            dockConflicts: 0,
            makespanHours: Math.max(4, (maxEndSlot / 48) * 24),
            onTimeRatePct: onTimePct,
            dockUtilizationPct: Math.min(
              100,
              (totalBusySlots / Math.max(1, dockCount * Math.max(1, maxEndSlot))) * 100
            ),
          };
          accumulatedMs = Math.max(1, Math.round(performance.now() - t0));
          emitSnapshot();
        }
        break;
      }

      case 'BENCHMARK_POINT':
        runBenchmarkPoint(cmd.payload);
        break;
    }
  } catch (err) {
    emit({
      type: 'ERROR',
      payload: {
        message: err instanceof Error ? err.message : 'Worker execution error',
      },
    });
  }
};
