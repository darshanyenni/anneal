import { distKm } from '@/engine/scenarios';
import type {
  AnnealingParams,
  DisruptionEvent,
  OptimizationDomain,
  ScenarioPreset,
  WorkerSnapshot,
} from '@/types/simulation';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportScenarioJson(
  meta: {
    domain: OptimizationDomain;
    scenario: ScenarioPreset;
    params: AnnealingParams;
    disruptions: DisruptionEvent[];
  },
  snapshot: WorkerSnapshot | null
) {
  const filename = `nexus-dispatch-plan-${meta.domain}-${meta.scenario.id}-${meta.params.nodeScale}n.json`;
  const qDist =
    snapshot?.quantumSolution.kind === 'routing'
      ? snapshot.quantumSolution.totalDistanceKm
      : 0;
  const estFuelCostInr = Math.round((qDist / 6.5) * 104.11);
  const payload = {
    exportedAt: new Date().toISOString(),
    currency: 'INR',
    fuelBenchmarkRateInrPerL: 104.11,
    estQuantumFuelCostInr: estFuelCostInr,
    domain: meta.domain,
    scenario: meta.scenario,
    params: meta.params,
    disruptions: meta.disruptions,
    telemetry: snapshot
      ? {
          iteration: snapshot.iteration,
          status: snapshot.status,
          classicalEnergy: snapshot.classicalEnergy,
          quantumEnergy: snapshot.quantumEnergy,
          energyReductionPct: snapshot.energyReductionPct,
          elapsedMs: snapshot.elapsedMs,
          metrics: snapshot.metrics,
          convergenceHistory: snapshot.oscilloscope.history,
        }
      : null,
    solutions: snapshot
      ? {
          classical: snapshot.classicalSolution,
          quantum: snapshot.quantumSolution,
        }
      : null,
  };
  triggerDownload(filename, JSON.stringify(payload, null, 2), 'application/json');
}

export function exportScenarioCsv(
  meta: {
    domain: OptimizationDomain;
    scenario: ScenarioPreset;
    params: AnnealingParams;
  },
  snapshot: WorkerSnapshot | null
) {
  if (!snapshot || !snapshot.graph) return;
  const filename = `nexus-dispatch-plan-${meta.domain}-${meta.scenario.id}-${meta.params.nodeScale}n.csv`;
  const rows: string[] = [];
  const { graph, quantumSolution } = snapshot;

  if (snapshot.domain === 'routing' && quantumSolution.kind === 'routing') {
    rows.push('vehicle_id,stop_sequence,node_id,x,y,demand,route_load,route_distance_km,est_fuel_cost_inr');
    quantumSolution.routes.forEach((route, vIdx) => {
      if (route.length === 0) return;
      let routeLoad = 0;
      let routeDist = 0;
      let prev = graph.nodes[0];
      for (const nid of route) {
        const nd = graph.nodes[nid];
        if (!nd) continue;
        routeLoad += nd.demand;
        routeDist += distKm(prev.x, prev.y, nd.x, nd.y);
        prev = nd;
      }
      routeDist += distKm(prev.x, prev.y, graph.nodes[0].x, graph.nodes[0].y);

      route.forEach((nid, seq) => {
        const nd = graph.nodes[nid];
        if (!nd) return;
        rows.push(
          [
            `VEH-${String(vIdx + 1).padStart(2, '0')}`,
            seq + 1,
            nid,
            nd.x.toFixed(4),
            nd.y.toFixed(4),
            nd.demand,
            routeLoad,
            routeDist.toFixed(2),
            Math.round((routeDist / 6.5) * 104.11),
          ].join(',')
        );
      });
    });
  } else if (snapshot.domain === 'warehouse' && quantumSolution.kind === 'warehouse') {
    rows.push('hub_id,x,y,capacity,assigned_nodes,total_load,utilization_pct,avg_radius_km');
    for (const hId of quantumSolution.activeHubIds) {
      const hub = graph.candidateHubs[hId];
      if (!hub) continue;
      let assignedCount = 0;
      let distSum = 0;
      for (let i = 1; i < graph.nodes.length; i++) {
        if (quantumSolution.assignments[i] === hId) {
          assignedCount++;
          distSum += distKm(graph.nodes[i].x, graph.nodes[i].y, hub.x, hub.y);
        }
      }
      const totalLoad = quantumSolution.hubLoads[hId] ?? 0;
      const utilPct = (totalLoad / Math.max(1, hub.capacity)) * 100;
      const avgRad = assignedCount > 0 ? distSum / assignedCount : 0;
      rows.push(
        [
          hub.label,
          hub.x.toFixed(4),
          hub.y.toFixed(4),
          hub.capacity,
          assignedCount,
          totalLoad,
          utilPct.toFixed(1),
          avgRad.toFixed(2),
        ].join(',')
      );
    }
  } else if (snapshot.domain === 'scheduling' && quantumSolution.kind === 'scheduling') {
    rows.push('dock_id,shipment_id,start_hour,end_hour,due_hour,status,tardiness_hrs');
    for (const b of quantumSolution.blocks) {
      const sh = graph.shipments[b.shipmentId];
      const due = sh?.dueTime ?? b.endSlot;
      const tardiness = Math.max(0, b.endSlot - due);
      const statusStr = b.hasConflict ? 'CONFLICT' : b.isTardy ? 'TARDY' : 'ON_TIME';
      rows.push(
        [
          `DOCK-${String(b.dockId + 1).padStart(2, '0')}`,
          `WV-${String(b.shipmentId + 1).padStart(3, '0')}`,
          b.startSlot,
          b.endSlot,
          due,
          statusStr,
          tardiness,
        ].join(',')
      );
    }
  }

  triggerDownload(filename, rows.join('\n'), 'text/csv;charset=utf-8;');
}
