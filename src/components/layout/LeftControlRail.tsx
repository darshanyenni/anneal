import {
  AlertTriangle,
  BarChart3,
  Flame,
  Layers,
  Truck,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { ChaosTool } from '@/types/simulation';
import { cn } from '@/lib/utils';

const CHAOS_TOOLS: {
  id: ChaosTool;
  label: string;
  code: string;
  icon: typeof Waves;
}[] = [
  { id: 'flood_corridor', label: 'FLOOD CORRIDOR', code: 'C-01', icon: Waves },
  { id: 'hub_outage', label: 'HUB OUTAGE', code: 'C-02', icon: Zap },
  { id: 'demand_spike', label: '3x DEMAND SPIKE', code: 'C-03', icon: Flame },
  { id: 'dock_strike', label: 'DOCK STRIKE', code: 'C-04', icon: AlertTriangle },
];

const ASSET_LABEL_BY_DOMAIN = {
  routing: 'Fleet Vehicles',
  warehouse: 'Active Hubs',
  scheduling: 'Loading Docks',
} as const;

export function LeftControlRail() {
  const {
    domain,
    scenario,
    params,
    updateParams,
    armedChaosTool,
    toggleChaosTool,
    disruptions,
    removeDisruption,
    clearDisruptions,
    leftRailOpen,
    setLeftRailOpen,
    setBenchmarkModalOpen,
  } = useSimulationStore();

  if (!leftRailOpen) return null;

  return (
    <aside className="w-[256px] 2xl:w-[288px] shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-col overflow-y-auto select-none z-20 max-[1279px]:fixed max-[1279px]:top-[52px] max-[1279px]:bottom-[112px] max-[1279px]:left-0 max-[1279px]:shadow-lg">
      {/* Rail Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
          <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[var(--ink-secondary)] uppercase">
            Topology &amp; Chaos
          </span>
        </div>
        <button
          type="button"
          onClick={() => setLeftRailOpen(false)}
          className="xl:hidden text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          aria-label="Close Control Rail"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Demo Scenario Metadata Card */}
      <div className="p-3.5 space-y-2.5 border-b border-[var(--border-hairline)]">
        <div className="flex items-center justify-between gap-2">
          <Badge
            variant="outline"
            className="rounded-[3px] border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-1.5 py-0 font-mono text-[9px] font-semibold tracking-[0.06em] text-[var(--ink-secondary)]"
          >
            DEMO SCENARIO
          </Badge>
          <span className="font-tabular text-[10px] text-[var(--ink-muted)]">
            {params.nodeScale}×{params.assetCount} QUBO
          </span>
        </div>

        <div>
          <div className="font-display text-[13px] font-semibold tracking-[-0.01em] text-[var(--ink-primary)] leading-tight">
            {scenario.name}
          </div>
          <div className="font-tabular text-[10px] text-[var(--ink-secondary)] mt-0.5">
            {scenario.region}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <div className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 py-1.5">
            <div className="font-mono text-[9px] text-[var(--ink-muted)] uppercase">
              QUBO Nodes
            </div>
            <div className="font-tabular text-[13px] font-semibold text-[var(--ink-primary)]">
              {params.nodeScale}
            </div>
          </div>
          <div className="rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 py-1.5">
            <div className="font-mono text-[9px] text-[var(--ink-muted)] uppercase">
              {ASSET_LABEL_BY_DOMAIN[domain]}
            </div>
            <div className="font-tabular text-[13px] font-semibold text-[var(--ink-primary)]">
              {params.assetCount}
            </div>
          </div>
        </div>
      </div>

      {/* Scale & Topology Controls */}
      <div className="p-3.5 space-y-3.5 border-b border-[var(--border-hairline)]">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <Truck className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[var(--ink-secondary)] uppercase">
              Scale &amp; Topology
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBenchmarkModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--accent-quantum)] hover:border-[var(--accent-quantum)] cursor-pointer"
          >
            <BarChart3 className="h-2.5 w-2.5" />
            <span>SCALE BENCHMARK</span>
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
              Node Scale (N)
            </span>
            <span className="font-tabular text-[11px] font-semibold text-[var(--ink-primary)]">
              {params.nodeScale}
            </span>
          </div>
          <Slider
            value={[params.nodeScale]}
            min={50}
            max={500}
            step={10}
            onValueChange={(val) => {
              const next = Array.isArray(val) ? val[0] : val;
              updateParams({ nodeScale: next });
            }}
            className="cursor-pointer"
          />
          <div className="flex justify-between font-tabular text-[9px] text-[var(--ink-muted)]">
            <span>50</span>
            <span>250</span>
            <span>500</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
              {ASSET_LABEL_BY_DOMAIN[domain]}
            </span>
            <span className="font-tabular text-[11px] font-semibold text-[var(--ink-primary)]">
              {params.assetCount}
            </span>
          </div>
          <Slider
            value={[params.assetCount]}
            min={4}
            max={32}
            step={1}
            onValueChange={(val) => {
              const next = Array.isArray(val) ? val[0] : val;
              updateParams({ assetCount: next });
            }}
            className="cursor-pointer"
          />
          <div className="flex justify-between font-tabular text-[9px] text-[var(--ink-muted)]">
            <span>4</span>
            <span>18</span>
            <span>32</span>
          </div>
        </div>
      </div>

      {/* Chaos Injection Palette + Disruption Ledger */}
      <div className="p-3.5 space-y-2.5 border-b border-[var(--border-hairline)]">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[var(--ink-secondary)] uppercase">
            Chaos Injection
          </span>
          {disruptions.length > 0 && (
            <button
              type="button"
              onClick={clearDisruptions}
              className="font-mono text-[9px] font-semibold text-[var(--accent-classical)] hover:underline cursor-pointer"
            >
              CLEAR ALL CHAOS
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          {CHAOS_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const armed = armedChaosTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={armed}
                onClick={() => toggleChaosTool(tool.id)}
                className={cn(
                  'group flex items-center justify-between rounded-[5px] border px-2.5 py-2 text-left transition-all cursor-pointer active:scale-[0.99]',
                  armed
                    ? 'border-[var(--accent-classical)] bg-[#FF3B00]/8 shadow-[0_0_0_1px_var(--accent-classical)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] hover:border-[var(--ink-muted)]'
                )}
              >
                <div className="flex items-center gap-2">
                  <Icon
                    className={cn(
                      'h-3.5 w-3.5',
                      armed
                        ? 'text-[var(--accent-classical)]'
                        : 'text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]'
                    )}
                  />
                  <span
                    className={cn(
                      'font-mono text-[11px] font-medium',
                      armed
                        ? 'text-[var(--accent-classical)] font-semibold'
                        : 'text-[var(--ink-primary)]'
                    )}
                  >
                    {tool.label}
                  </span>
                </div>
                <span className="font-tabular text-[9px] text-[var(--ink-muted)]">
                  {armed ? 'ARMED' : tool.code}
                </span>
              </button>
            );
          })}
        </div>

        {armedChaosTool ? (
          <div className="rounded-[4px] border border-[var(--accent-classical)]/40 bg-[#FF3B00]/6 px-2.5 py-1.5 font-mono text-[10px] text-[var(--accent-classical)]">
            Click canvas to detonate (ESC to cancel)
          </div>
        ) : disruptions.length > 0 ? (
          <div className="space-y-1 pt-1">
            {disruptions.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-[4px] border border-[var(--accent-classical)]/35 bg-[var(--bg-recessed)] px-2 py-1 font-tabular text-[10px]"
              >
                <span className="text-[var(--accent-classical)] font-medium truncate">
                  {d.label} · ({(d.x > 1 ? d.x / 100 : d.x).toFixed(2)},{' '}
                  {(d.y > 1 ? d.y / 100 : d.y).toFixed(2)})
                </span>
                <button
                  type="button"
                  onClick={() => removeDisruption(d.id)}
                  aria-label={`Remove ${d.label}`}
                  className="ml-1.5 text-[var(--ink-muted)] hover:text-[var(--accent-classical)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="font-mono text-[10px] text-[var(--ink-muted)]">
            Arm a fault trigger, then click the blueprint stage to inject.
          </div>
        )}
      </div>

      {/* Algorithm Comparison Legend */}
      <div className="p-3.5 space-y-2 mt-auto">
        <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[var(--ink-secondary)] uppercase">
          Solver Legend
        </span>
        <Separator className="bg-[var(--border-hairline)]" />
        <div className="space-y-1.5 pt-0.5 font-mono text-[11px]">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-classical)] shrink-0" />
            <span className="text-[var(--ink-secondary)]">Classical Baseline</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-quantum)] shrink-0" />
            <span className="text-[var(--ink-secondary)]">SQA Tunneling</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-ground)] shrink-0" />
            <span className="text-[var(--ink-secondary)]">Ground State</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent-bifurcation)] shrink-0" />
            <span className="text-[var(--ink-secondary)]">Bifurcation</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
