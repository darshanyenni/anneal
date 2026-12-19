import { memo, useMemo } from 'react';
import { Power, PowerOff, RefreshCw, X } from 'lucide-react';
import { isHubDisabled } from '@/engine/scenarios';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { WorkerSnapshot } from '@/types/simulation';
import { cn } from '@/lib/utils';

interface Warehouse3DStageProps {
  snapshot: WorkerSnapshot | null;
}

export const Warehouse3DStage = memo(function Warehouse3DStage({
  snapshot,
}: Warehouse3DStageProps) {
  const {
    selectedHubId,
    setSelectedHubId,
    hubZoom,
    toggleHubOutage,
    stepSimulation,
    comparisonMode,
    telemetry,
  } = useSimulationStore();

  const graph = snapshot?.graph;
  const hubs = graph?.candidateHubs ?? [];
  const nodes = graph?.nodes ?? [];
  const disruptions = graph?.disruptions ?? [];
  const isClassical = comparisonMode === 'classical';
  const sol = isClassical
    ? snapshot?.classicalSolution.kind === 'warehouse'
      ? snapshot.classicalSolution
      : null
    : snapshot?.quantumSolution.kind === 'warehouse'
      ? snapshot.quantumSolution
      : null;

  const selectedHub = useMemo(
    () => hubs.find((h) => h.id === selectedHubId) ?? null,
    [hubs, selectedHubId]
  );

  // Build glowing curved SVG arcs from active hubs to sample assigned nodes
  const arcs = useMemo(() => {
    if (!sol || hubs.length === 0 || nodes.length === 0) return [];
    const list: Array<{
      id: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      cx: number;
      cy: number;
      highlighted: boolean;
    }> = [];
    for (let i = 1; i < nodes.length && list.length < 48; i += 1) {
      const hubId = sol.assignments[i];
      const hub = hubs.find((h) => h.id === hubId);
      const nd = nodes[i];
      if (!hub || !nd) continue;
      const x1 = hub.x * 100;
      const y1 = hub.y * 100;
      const x2 = nd.x * 100;
      const y2 = nd.y * 100;
      const cx = (x1 + x2) / 2;
      const cy = Math.min(y1, y2) - 6;
      list.push({
        id: `${hubId}-${i}`,
        x1,
        y1,
        x2,
        y2,
        cx,
        cy,
        highlighted: selectedHubId === null || selectedHubId === hubId,
      });
    }
    return list;
  }, [sol, hubs, nodes, selectedHubId]);

  const selectedOffline = selectedHub
    ? isHubDisabled(selectedHub, disruptions)
    : false;
  const selectedLoad = selectedHub ? sol?.hubLoads[selectedHub.id] ?? 0 : 0;
  const selectedCap = selectedHub
    ? Math.max(1, sol?.hubCapacities[selectedHub.id] ?? selectedHub.capacity)
    : 1;
  const selectedPct = Math.round((selectedLoad / selectedCap) * 100);
  const selectedAssignedCount =
    selectedHub && sol
      ? sol.assignments.filter((hid, idx) => idx > 0 && hid === selectedHub.id).length
      : 0;

  return (
    <div className="relative flex-1 min-h-0 overflow-hidden bg-gradient-to-b from-[#04081A] via-[#07102E] to-[#04081A] select-none flex items-center justify-center">
      {/* Subtle Radial 3D Ambient Glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(30,107,255,0.16), rgba(124,58,237,0.08) 42%, transparent 72%)',
        }}
      />

      {/* CSS 3D Isometric Plane */}
      <div
        className="relative w-[min(860px,92%)] h-[min(500px,84%)] transition-transform duration-300"
        style={{
          perspective: '1150px',
          transform: `scale(${hubZoom})`,
        }}
      >
        <div
          className="relative w-full h-full rounded-2xl border border-[#38BDF8]/25 bg-[#0B1434]/60 shadow-[0_32px_90px_rgba(0,0,0,0.65)]"
          style={{
            transform: 'rotateX(44deg) rotateZ(-14deg)',
            transformStyle: 'preserve-3d',
            backgroundImage:
              'linear-gradient(to right, rgba(56,189,248,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.08) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        >
          {/* Glowing Curved SVG Connection Arcs */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
          >
            {arcs.map((arc) => (
              <path
                key={arc.id}
                d={`M ${arc.x1} ${arc.y1} Q ${arc.cx} ${arc.cy} ${arc.x2} ${arc.y2}`}
                fill="none"
                stroke={isClassical ? '#FF8C1A' : '#00D8FF'}
                strokeWidth={arc.highlighted ? '0.45' : '0.2'}
                strokeOpacity={arc.highlighted ? 0.52 : 0.14}
              />
            ))}
          </svg>

          {/* Isometric Glowing 3D Hub Pillars */}
          {hubs.map((hub) => {
            const offline = isHubDisabled(hub, disruptions);
            const active = sol?.activeHubIds.includes(hub.id) ?? false;
            const load = sol?.hubLoads[hub.id] ?? 0;
            const cap = Math.max(1, sol?.hubCapacities[hub.id] ?? hub.capacity);
            const utilPct = Math.min(125, Math.round((load / cap) * 100));
            const pillarHeight = offline
              ? 12
              : active
                ? Math.max(26, Math.min(115, 22 + utilPct * 0.85))
                : 18;
            const isSelected = selectedHubId === hub.id;
            const pillarColor = offline
              ? '#EF4444'
              : utilPct > 92
                ? '#FF8C1A'
                : isClassical
                  ? '#F97316'
                  : '#00E58F';

            return (
              <button
                key={hub.id}
                type="button"
                onClick={() => setSelectedHubId(isSelected ? null : hub.id)}
                style={{
                  left: `${Math.min(88, Math.max(10, hub.x * 100))}%`,
                  top: `${Math.min(86, Math.max(12, hub.y * 100))}%`,
                  transform: 'translate(-50%, -50%)',
                  transformStyle: 'preserve-3d',
                }}
                className={cn(
                  'group absolute cursor-pointer transition-all duration-300 focus:outline-none',
                  offline ? 'opacity-45' : 'opacity-100 hover:-translate-y-1.5'
                )}
              >
                {/* Base Glowing Footprint Ring */}
                <div
                  className="h-9 w-9 rounded-full border transition-transform group-hover:scale-110"
                  style={{
                    borderColor: isSelected ? '#00D8FF' : `${pillarColor}88`,
                    backgroundColor: `${pillarColor}1A`,
                    boxShadow: isSelected
                      ? '0 0 24px rgba(0,216,255,0.65)'
                      : `0 0 16px ${pillarColor}44`,
                  }}
                />

                {/* 3D Extruded Pillar */}
                <div
                  className="absolute left-1/2 bottom-1/2 -translate-x-1/2 w-5 rounded-t-md border transition-all duration-500"
                  style={{
                    height: `${pillarHeight}px`,
                    transformOrigin: 'bottom center',
                    transform: 'rotateX(-44deg) rotateZ(14deg)',
                    borderColor: `${pillarColor}CC`,
                    background: offline
                      ? 'linear-gradient(180deg, rgba(239,68,68,0.4), rgba(15,23,42,0.8))'
                      : `linear-gradient(180deg, ${pillarColor}, rgba(11,20,52,0.92))`,
                    boxShadow: offline
                      ? 'none'
                      : `0 0 22px ${pillarColor}55, inset 0 1px 0 rgba(255,255,255,0.35)`,
                  }}
                >
                  {/* Floating Label Pill on Top of Pillar */}
                  <div
                    className={cn(
                      'absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-bold shadow-lg backdrop-blur-md',
                      isSelected
                        ? 'border-[#00D8FF] bg-[#04081A]/95 text-[#00D8FF]'
                        : offline
                          ? 'border-[#EF4444]/60 bg-[#04081A]/90 text-[#F87171]'
                          : 'border-[#38BDF8]/35 bg-[#04081A]/85 text-[#F3F5F8]'
                    )}
                  >
                    H{String(hub.id + 1).padStart(2, '0')} ·{' '}
                    {offline ? 'OFFLINE' : `${utilPct}%`}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Top-Left 3D Legend Pill */}
      <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-[#38BDF8]/25 bg-[#04081A]/80 px-2.5 py-1.5 backdrop-blur-md font-mono text-[10px] text-[var(--ink-secondary)]">
        <span className="text-[#00D8FF] font-semibold">3D ISOMETRIC HUBS</span> · Pillar height = utilization % · Click any hub to inspect or rebalance
      </div>

      {/* Click-to-Open Hub Inspector Card with Rebalance */}
      {selectedHub && (
        <div className="absolute top-3 right-3 z-30 w-[290px] rounded-xl border border-[#00D8FF]/45 bg-[#07102E]/95 p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] backdrop-blur-md space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#00D8FF]">
                Hub H{String(selectedHub.id + 1).padStart(2, '0')}
              </div>
              <h4 className="font-display text-[15px] font-bold text-[var(--ink-primary)]">
                {selectedHub.label}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setSelectedHubId(null)}
              aria-label="Close Hub Inspector"
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 font-tabular text-[11px]">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/75 p-2">
              <div className="font-mono text-[9px] text-[var(--ink-muted)]">Utilization</div>
              <div
                className={cn(
                  'font-bold text-[14px]',
                  selectedOffline
                    ? 'text-[#F87171]'
                    : selectedPct > 90
                      ? 'text-[#FF8C1A]'
                      : 'text-[#00E58F]'
                )}
              >
                {selectedOffline ? 'OFFLINE' : `${selectedPct}%`}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/75 p-2">
              <div className="font-mono text-[9px] text-[var(--ink-muted)]">Load / Cap</div>
              <div className="font-bold text-[14px] text-[var(--ink-primary)]">
                {selectedLoad}/{selectedCap}u
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/75 p-2">
              <div className="font-mono text-[9px] text-[var(--ink-muted)]">Assigned Stops</div>
              <div className="font-bold text-[14px] text-[var(--ink-primary)]">
                {selectedAssignedCount}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[#04081A]/75 p-2">
              <div className="font-mono text-[9px] text-[var(--ink-muted)]">Solve Time</div>
              <div className="font-bold text-[14px] text-[#00D8FF]">
                {telemetry.convergenceMs !== null
                  ? `${Math.round(telemetry.convergenceMs)} ms`
                  : '—'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepSimulation()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 rounded-lg bg-[#1E6BFF] hover:bg-[#1557D6] px-3 font-mono text-[10.5px] font-semibold text-white cursor-pointer transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Rebalance</span>
            </button>
            <button
              type="button"
              onClick={() =>
                toggleHubOutage(
                  selectedHub.id,
                  selectedHub.x,
                  selectedHub.y,
                  selectedHub.label
                )
              }
              className={cn(
                'inline-flex items-center justify-center gap-1 h-8 rounded-lg border px-2.5 font-mono text-[10.5px] font-semibold cursor-pointer transition-colors',
                selectedOffline
                  ? 'border-[#00E58F]/50 bg-[#00E58F]/15 text-[#00E58F]'
                  : 'border-[#EF4444]/50 bg-[#EF4444]/15 text-[#F87171]'
              )}
            >
              {selectedOffline ? (
                <>
                  <Power className="h-3.5 w-3.5" />
                  <span>Restore</span>
                </>
              ) : (
                <>
                  <PowerOff className="h-3.5 w-3.5" />
                  <span>Outage</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
