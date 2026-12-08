import type {
  CompiledDisruptionSpec,
  CompiledScenarioSpec,
  QuboAuditReport,
} from '@/services/routingConfig';
import type {
  AnnealingParams,
  OptimizationDomain,
  WorkerSnapshot,
} from '@/types/simulation';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function compileScenarioOffline(prompt: string): CompiledScenarioSpec {
  const text = prompt.toLowerCase();
  const matchedRules: string[] = [];

  // 1. Domain cues
  let domain: OptimizationDomain = 'routing';
  if (/(schedule|dock|wave|port|gantt|slot)/.test(text)) {
    domain = 'scheduling';
    matchedRules.push('domain→scheduling');
  } else if (/(warehouse|hub|fulfillment|facility|depot|rebalance)/.test(text)) {
    domain = 'warehouse';
    matchedRules.push('domain→warehouse');
  } else if (/(route|fleet|truck|delivery|airlift|corridor|spine)/.test(text)) {
    domain = 'routing';
    matchedRules.push('domain→routing');
  }

  // 2. Geography cues
  let scenarioId = 'deccan-monsoon';
  if (/(tokyo|micro|bay|kanto|shinjuku)/.test(text)) {
    scenarioId = 'tokyo-micro';
    matchedRules.push('geo→tokyo-micro');
  } else if (/(rotterdam|rhine|ruhr|europoort)/.test(text)) {
    scenarioId = 'rotterdam-ruhr';
    matchedRules.push('geo→rotterdam-ruhr');
  } else if (/(pacific|island|med|airlift|relief|archipelago)/.test(text)) {
    scenarioId = 'pacific-med-air';
    matchedRules.push('geo→pacific-med-air');
  } else if (/(deccan|mumbai|pune|monsoon|ghat)/.test(text)) {
    scenarioId = 'deccan-monsoon';
    matchedRules.push('geo→deccan-monsoon');
  }

  // 3. Numeric scale mentions
  let nodeScale =
    scenarioId === 'tokyo-micro'
      ? 320
      : scenarioId === 'rotterdam-ruhr'
        ? 240
        : scenarioId === 'pacific-med-air'
          ? 160
          : 180;
  const nodeMatch = text.match(/(\d{2,3})\s*(?:nodes?|stops?|points?|customers?)/);
  if (nodeMatch) {
    nodeScale = clamp(Math.round(Number(nodeMatch[1]) / 10) * 10, 50, 500);
    matchedRules.push(`nodes→${nodeScale}`);
  } else {
    const bareNum = text.match(/\b(1\d\d|2\d\d|3\d\d|4\d\d|500)\b/);
    if (bareNum) {
      nodeScale = clamp(Math.round(Number(bareNum[1]) / 10) * 10, 50, 500);
      matchedRules.push(`nodes→${nodeScale}`);
    }
  }

  let assetCount = 14;
  const assetMatch = text.match(/(\d{1,2})\s*(?:docks?|hubs?|vehicles?|trucks?|planes?)/);
  if (assetMatch) {
    assetCount = clamp(Number(assetMatch[1]), 4, 32);
    matchedRules.push(`assets→${assetCount}`);
  }

  // 4. Physics cues
  let gamma = 2.4;
  let temperature = 0.45;
  let trotterSlices: 4 | 8 | 16 = 8;

  if (/(deep tunneling|high tunneling|tunnel|escape)/.test(text)) {
    gamma = 3.6;
    trotterSlices = 16;
    matchedRules.push('physics→deep-tunneling(Γ=3.6,M=16)');
  }
  if (/(low temp|sharp|quench|urgent|high-urgency)/.test(text)) {
    temperature = 0.18;
    matchedRules.push('physics→low-T(0.18)');
  }

  // 5. Chaos cues
  const disruptions: CompiledDisruptionSpec[] = [];
  if (/(flood|monsoon|washout|rain)/.test(text)) {
    disruptions.push({
      type: 'flood_corridor',
      x: 0.46,
      y: 0.48,
      label: 'FLOOD #1 · ×2.8 COST',
    });
    matchedRules.push('chaos→flood_corridor');
  }
  if (/(outage|fire|blackout|offline)/.test(text)) {
    const countMatch = text.match(/(\d)\s*(?:central\s*)?(?:hub\s*)?outage/);
    const count = countMatch ? Math.min(2, Math.max(1, Number(countMatch[1]))) : 1;
    disruptions.push({
      type: 'hub_outage',
      x: 0.44,
      y: 0.44,
      label: 'OUTAGE #1',
    });
    if (count > 1) {
      disruptions.push({
        type: 'hub_outage',
        x: 0.58,
        y: 0.42,
        label: 'OUTAGE #2',
      });
    }
    matchedRules.push(`chaos→hub_outage×${count}`);
  }
  if (/(spike|surge|3x|demand)/.test(text)) {
    disruptions.push({
      type: 'demand_spike',
      x: 0.6,
      y: 0.5,
      label: 'SPIKE #1 · 3× DEM',
    });
    matchedRules.push('chaos→demand_spike');
  }
  if (/(strike|dock|picket|closure)/.test(text)) {
    disruptions.push({
      type: 'dock_strike',
      x: 0.35,
      y: 0.5,
      label: 'STRIKE #1',
    });
    matchedRules.push('chaos→dock_strike');
  }

  return {
    domain,
    scenarioId,
    nodeScale,
    assetCount,
    gamma,
    temperature,
    trotterSlices,
    disruptions,
    rationale: `Deterministic rule match: ${matchedRules.length > 0 ? matchedRules.join(', ') : 'default baseline topology'}.`,
  };
}

export function auditQuboOffline(
  snapshot: WorkerSnapshot | null,
  params: AnnealingParams
): QuboAuditReport {
  const diagnosis: string[] = [];
  let recGamma = params.gamma;
  let recTemp = params.temperature;
  let recSlices: 4 | 8 | 16 = params.trotterSlices;

  if (!snapshot) {
    return {
      diagnosis: [
        'Solver telemetry is initializing; baseline Ising Hamiltonian not yet sampled.',
        'Recommended initial sweep uses elevated transverse field Γ to explore basins.',
      ],
      hamiltonianNotes:
        'H = H_obj + λ₁H_cap + λ₂H_chaos; initialize with Γ=2.80, M=8 before cooling.',
      recommendedParams: { gamma: 2.8, temperature: 0.35, trotterSlices: 8 },
    };
  }

  const gain = snapshot.energyReductionPct;
  const spread = snapshot.trotterSpread;
  const qm = snapshot.metrics.quantum;
  const disruptionCount = snapshot.graph.disruptions.length;

  if (snapshot.domain === 'routing') {
    const crossings = qm.routeCrossings ?? 0;
    const capViol = qm.capacityViolations ?? 0;
    diagnosis.push(
      `Current energy reduction is ${gain.toFixed(1)}% (${snapshot.classicalEnergy.toFixed(0)} → ${snapshot.quantumEnergy.toFixed(0)}) with ${crossings} residual route crossings.`
    );
    if (capViol > 0) {
      diagnosis.push(
        `Detected ${capViol} vehicle capacity violation(s); λ₁H_cap penalty is dominating local moves.`
      );
      recGamma = Math.min(4.0, Number((params.gamma + 0.65).toFixed(2)));
      recSlices = 16;
    } else if (crossings > 15) {
      diagnosis.push(
        `Elevated crossing density (${crossings}) indicates barrier trapping in 2-opt neighborhoods.`
      );
      recGamma = Math.min(4.0, Number(Math.max(2.6, params.gamma + 0.4).toFixed(2)));
      recTemp = Math.max(0.08, Number((params.temperature * 0.7).toFixed(2)));
      recSlices = 16;
    } else {
      diagnosis.push(
        `Routes are largely untangled (Trotter spread ${spread.toFixed(2)}); lower thermal noise sharpens ground-state lock.`
      );
      recTemp = Math.max(0.05, Number((params.temperature * 0.6).toFixed(2)));
    }
  } else if (snapshot.domain === 'warehouse') {
    const variance = qm.loadVariance ?? 0;
    const peakLoad = qm.maxHubLoadPct ?? 0;
    diagnosis.push(
      `Hub allocation achieves ${gain.toFixed(1)}% energy reduction with load variance ${variance.toFixed(1)} σ² and peak hub load ${peakLoad.toFixed(1)}%.`
    );
    if (peakLoad > 98) {
      diagnosis.push(
        `Peak hub utilization (${peakLoad.toFixed(1)}%) exceeds safe capacity threshold; widen Trotter coupling to swap overloaded hubs.`
      );
      recGamma = Math.min(4.0, Number(Math.max(2.8, params.gamma + 0.5).toFixed(2)));
      recSlices = 16;
    } else {
      diagnosis.push(
        `Catchment territories are well balanced; cooling T to ${Math.max(0.1, params.temperature * 0.65).toFixed(2)} stabilizes p-median selection.`
      );
      recTemp = Math.max(0.1, Number((params.temperature * 0.65).toFixed(2)));
    }
  } else {
    const conflicts = qm.dockConflicts ?? 0;
    const makespan = qm.makespanHours ?? 0;
    diagnosis.push(
      `bSB oscillator lattice achieves ${gain.toFixed(1)}% energy reduction (${makespan.toFixed(1)}h makespan, ${conflicts} dock conflicts).`
    );
    if (conflicts > 0) {
      diagnosis.push(
        `Residual dock contention (${conflicts} conflicts) requires stronger pumping modulation Γ to bifurcate competing waves.`
      );
      recGamma = Math.min(4.0, Number(Math.max(3.0, params.gamma + 0.6).toFixed(2)));
      recTemp = Math.max(0.05, Number((params.temperature * 0.55).toFixed(2)));
    } else {
      diagnosis.push(
        `Zero dock conflicts achieved; reducing thermal jitter T=${Math.max(0.05, params.temperature * 0.5).toFixed(2)} compresses wave makespan.`
      );
      recTemp = Math.max(0.05, Number((params.temperature * 0.5).toFixed(2)));
    }
  }

  if (disruptionCount > 0) {
    diagnosis.push(
      `${disruptionCount} active chaos zone(s) inflating λ₂H_chaos; elevated Γ=${Math.min(4, Math.max(recGamma, 3.1)).toFixed(2)} enables barrier tunneling around damaged corridors.`
    );
    recGamma = Math.min(4.0, Number(Math.max(recGamma, 3.1).toFixed(2)));
    recSlices = 16;
  }

  const hamiltonianNotes =
    snapshot.domain === 'routing'
      ? `H = H_dist + λ₁H_cap + λ₂H_tw | M=${recSlices} replicas govern J_⊥ tunneling across CVRP capacity barriers.`
      : snapshot.domain === 'warehouse'
        ? `H = H_loc + λ₁H_cap + λ₂H_dist | Binary hub spins y_j ∈ {0,1} balance p-median catchment variance.`
        : `H = H_make + λ₁H_dock + λ₂H_prec | Symplectic bSB oscillators x_i ∈ [-1,+1] resolve dock contention.`;

  return {
    diagnosis,
    hamiltonianNotes,
    recommendedParams: {
      gamma: recGamma,
      temperature: recTemp,
      trotterSlices: recSlices,
    },
  };
}
