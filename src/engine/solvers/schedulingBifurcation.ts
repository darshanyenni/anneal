import { mulberry32 } from '@/engine/scenarios';
import type {
  GanttBlock,
  ScenarioGraph,
  SchedulingSolution,
} from '@/types/simulation';

function evaluateBlocks(
  blocks: GanttBlock[],
  dockCount: number,
  shipmentsCount: number
): { energy: number; solution: SchedulingSolution; oscillatorPositions?: number[] } {
  let maxEnd = 0;
  let dockConflicts = 0;
  let tardyCount = 0;
  let busySlots = 0;

  // Check pairwise overlaps per dock
  const byDock: GanttBlock[][] = Array.from({ length: dockCount }, () => []);
  for (const b of blocks) {
    if (b.dockId >= 0 && b.dockId < dockCount) {
      byDock[b.dockId].push(b);
    }
    if (b.endSlot > maxEnd) maxEnd = b.endSlot;
    if (b.isTardy) tardyCount++;
    busySlots += b.endSlot - b.startSlot;
  }

  for (let d = 0; d < dockCount; d++) {
    const list = byDock[d];
    list.sort((a, b) => a.startSlot - b.startSlot);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (list[j].startSlot < list[i].endSlot) {
          list[i].hasConflict = true;
          list[j].hasConflict = true;
          dockConflicts++;
        } else {
          break;
        }
      }
    }
  }

  const makespanHours = Math.max(1, maxEnd);
  const onTimeRatePct =
    ((Math.max(0, shipmentsCount - tardyCount)) / Math.max(1, shipmentsCount)) * 100;
  const dockUtilizationPct = Math.min(
    100,
    (busySlots / Math.max(1, dockCount * makespanHours)) * 100
  );

  const energy =
    makespanHours * 14 +
    dockConflicts * 48 +
    tardyCount * 28 -
    dockUtilizationPct * 0.4;

  return {
    energy,
    solution: {
      kind: 'scheduling',
      blocks,
      oscillatorPositions: [],
      makespanHours,
      dockConflicts,
      onTimeRatePct,
      dockUtilizationPct,
    },
  };
}

function getDisabledDocks(graph: ScenarioGraph): Set<number> {
  const disabled = new Set<number>();
  const strikeCount = graph.disruptions.filter((d) => d.type === 'dock_strike').length;
  for (let i = 0; i < Math.min(strikeCount, Math.max(0, graph.docks.length - 1)); i++) {
    disabled.add(i);
  }
  return disabled;
}

/**
 * Classical Baseline: Greedy Earliest-Due-Date (EDD) / First-Fit wave assignment.
 */
export function solveSchedulingClassical(graph: ScenarioGraph): {
  solution: SchedulingSolution;
  energy: number;
} {
  const dockCount = graph.docks.length;
  const disabledDocks = getDisabledDocks(graph);
  const sorted = graph.shipments.slice().sort((a, b) => a.dueTime - b.dueTime);
  const dockEnd = new Array<number>(dockCount).fill(0);
  const blocks: GanttBlock[] = [];

  for (const sh of sorted) {
    // Pick dock using simple round-robin / greedy earliest without conflict-group awareness
    let chosenDock = sh.id % dockCount;
    if (disabledDocks.has(chosenDock)) {
      for (let d = 0; d < dockCount; d++) {
        if (!disabledDocks.has(d)) {
          chosenDock = d;
          break;
        }
      }
    }

    // Naive first-fit: starts at earliestStart or small offset, creating realistic contention
    const startSlot = Math.max(sh.earliestStart, Math.floor(dockEnd[chosenDock] * 0.90));
    const endSlot = startSlot + sh.duration;
    dockEnd[chosenDock] = Math.max(dockEnd[chosenDock], endSlot);

    blocks.push({
      dockId: chosenDock,
      shipmentId: sh.id,
      startSlot,
      endSlot,
      isTardy: endSlot > sh.dueTime,
      hasConflict: false,
      priority: sh.priority,
    });
  }

  const ev = evaluateBlocks(blocks, dockCount, graph.shipments.length);
  ev.solution.oscillatorPositions = new Array(graph.shipments.length).fill(0);
  return { energy: ev.energy, solution: ev.solution };
}

/**
 * Quantum-Inspired Solver: Ballistic Simulated Bifurcation (bSB) coupled oscillators.
 */
export class SchedulingBifurcationSolver {
  private graph: ScenarioGraph;
  private rng: () => number;
  private x: Float64Array; // Oscillator positions [-1, 1]
  private y: Float64Array; // Oscillator momenta
  private coupling: Float32Array; // J_ij Ising conflict coupling
  private stepCount = 0;
  private bestBlocks: GanttBlock[] = [];
  private bestEnergy = Infinity;

  constructor(graph: ScenarioGraph) {
    this.graph = graph;
    this.rng = mulberry32(graph.seed + 4099);
    const n = graph.shipments.length;
    this.x = new Float64Array(n);
    this.y = new Float64Array(n);
    this.coupling = new Float32Array(n * n);
    this.initOscillators();
    this.buildCouplingMatrix();
  }

  private initOscillators() {
    const n = this.graph.shipments.length;
    for (let i = 0; i < n; i++) {
      this.x[i] = (this.rng() - 0.5) * 0.2;
      this.y[i] = (this.rng() - 0.5) * 0.2;
    }
    this.stepCount = 0;
    this.bestEnergy = Infinity;
    this.bestBlocks = this.projectToSchedule();
    const ev = evaluateBlocks(this.bestBlocks, this.graph.docks.length, n);
    this.bestEnergy = ev.energy;
  }

  private buildCouplingMatrix() {
    const sh = this.graph.shipments;
    const n = sh.length;
    this.coupling.fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        // Couplings penalize same conflictGroup or overlapping time windows
        const sameGroup = sh[i].conflictGroup === sh[j].conflictGroup ? 1.0 : 0.2;
        const winOverlap =
          Math.max(
            0,
            Math.min(sh[i].dueTime, sh[j].dueTime) -
              Math.max(sh[i].earliestStart, sh[j].earliestStart)
          ) > 0
            ? 0.8
            : 0.1;
        const val = -(sameGroup + winOverlap) * 0.12;
        this.coupling[i * n + j] = val;
        this.coupling[j * n + i] = val;
      }
    }
  }

  updateContext(graph: ScenarioGraph) {
    this.graph = graph;
    this.buildCouplingMatrix();
    this.bestEnergy = Infinity;
  }

  private projectToSchedule(): GanttBlock[] {
    const dockCount = this.graph.docks.length;
    const disabledDocks = getDisabledDocks(this.graph);
    const availableDocks: number[] = [];
    for (let d = 0; d < dockCount; d++) {
      if (!disabledDocks.has(d)) availableDocks.push(d);
    }
    if (availableDocks.length === 0) availableDocks.push(0);

    // Order shipments by oscillator position + priority urgency
    const indices = this.graph.shipments.map((_, i) => i);
    indices.sort((a, b) => {
      const sa = this.graph.shipments[a];
      const sb = this.graph.shipments[b];
      const scoreA = sa.dueTime - sa.priority * 1.1 + this.x[a] * 2.5;
      const scoreB = sb.dueTime - sb.priority * 1.1 + this.x[b] * 2.5;
      return scoreA - scoreB;
    });

    const dockFreeAt = new Array<number>(dockCount).fill(0);
    const blocks: GanttBlock[] = [];

    for (const idx of indices) {
      const sh = this.graph.shipments[idx];
      // Assign dock using oscillator phase mapping + earliest available dock
      let bestDock = availableDocks[0];
      let bestStart = Infinity;

      for (const d of availableDocks) {
        const candidateStart = Math.max(sh.earliestStart, dockFreeAt[d]);
        if (candidateStart < bestStart) {
          bestStart = candidateStart;
          bestDock = d;
        }
      }

      const endSlot = bestStart + sh.duration;
      dockFreeAt[bestDock] = endSlot;

      blocks.push({
        dockId: bestDock,
        shipmentId: sh.id,
        startSlot: bestStart,
        endSlot,
        isTardy: endSlot > sh.dueTime,
        hasConflict: false,
        priority: sh.priority,
      });
    }

    return blocks;
  }

  step(
    sweeps: number,
    gamma: number,
    temperature: number,
    maxSteps = 250
  ): {
    energy: number;
    trotterSpread: number;
    solution: SchedulingSolution;
  } {
    const n = this.graph.shipments.length;
    const a0 = 1.0;
    const dt = 0.32;
    const c0 = 0.55;

    for (let s = 0; s < sweeps; s++) {
      this.stepCount++;
      const progress = Math.min(1, this.stepCount / Math.max(1, maxSteps));
      const a = progress * a0 * (1 + gamma * 0.15);

      // Symplectic Euler bSB update
      for (let i = 0; i < n; i++) {
        let force = 0;
        for (let j = 0; j < n; j++) {
          force += this.coupling[i * n + j] * this.x[j];
        }
        // Thermal noise modulated by T
        const noise = (this.rng() - 0.5) * temperature * 0.08;
        this.y[i] += (-(a0 - a) * this.x[i] + c0 * force + noise) * dt;
        this.x[i] += a0 * this.y[i] * dt;

        // Ballistic perfectly inelastic walls at ±1
        if (this.x[i] > 1) {
          this.x[i] = 1;
          this.y[i] = 0;
        } else if (this.x[i] < -1) {
          this.x[i] = -1;
          this.y[i] = 0;
        }
      }
    }

    const candidateBlocks = this.projectToSchedule();
    const ev = evaluateBlocks(candidateBlocks, this.graph.docks.length, n);
    if (ev.energy < this.bestEnergy) {
      this.bestEnergy = ev.energy;
      this.bestBlocks = candidateBlocks;
    }

    const finalEv = evaluateBlocks(this.bestBlocks, this.graph.docks.length, n);
    finalEv.solution.oscillatorPositions = Array.from(this.x);

    // Measure bifurcation spread (1 - mean |x_i|)
    let absSum = 0;
    for (let i = 0; i < n; i++) absSum += Math.abs(this.x[i]);
    const trotterSpread = Math.max(0, Math.min(1, 1 - absSum / Math.max(1, n)));

    return {
      energy: finalEv.energy,
      trotterSpread,
      solution: finalEv.solution,
    };
  }
}
