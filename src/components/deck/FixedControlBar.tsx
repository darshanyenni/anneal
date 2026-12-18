import { useEffect } from 'react';
import {
  Activity,
  BarChart3,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  StepForward,
  X,
} from 'lucide-react';
import {
  ChaosFloodIcon,
  ChaosOutageIcon,
  ChaosSpikeIcon,
  DisruptionIcon,
  DockDoorIcon,
} from '@/components/icons/LogisticsIcons';
import { TabularCounter } from '@/components/custom/TabularCounter';
import { TactileSegmentedControl } from '@/components/custom/TactileSegmentedControl';
import { TunnelingOscilloscope } from '@/components/deck/TunnelingOscilloscope';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { useSimulationStore } from '@/store/useSimulationStore';
import type { ChaosTool } from '@/types/simulation';
import { cn } from '@/lib/utils';

const CHAOS_CARDS: {
  id: ChaosTool;
  title: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'flood_corridor',
    title: 'Flood Corridor',
    desc: 'Slow regional transit routes',
    icon: ChaosFloodIcon,
  },
  {
    id: 'hub_outage',
    title: 'Hub Outage',
    desc: 'Disable nearest facility',
    icon: ChaosOutageIcon,
  },
  {
    id: 'demand_spike',
    title: '3x Demand Spike',
    desc: 'Triple local order load',
    icon: ChaosSpikeIcon,
  },
  {
    id: 'dock_strike',
    title: 'Dock Strike',
    desc: 'Block wave dock lane',
    icon: DockDoorIcon,
  },
];

const TROTTER_OPTIONS: { value: 4 | 8 | 16; label: string }[] = [
  { value: 4, label: 'M=4' },
  { value: 8, label: 'M=8' },
  { value: 16, label: 'M=16' },
];

export function FixedControlBar() {
  const {
    domain,
    status,
    fleetPlaying,
    params,
    updateParams,
    activeOverlay,
    toggleOverlay,
    closeOverlays,
    armedChaosTool,
    toggleChaosTool,
    disruptions,
    clearDisruptions,
    showGhosts,
    setShowGhosts,
    igniteAnneal,
    pauseAnneal,
    resetSimulation,
    stepSimulation,
    telemetry,
    setBenchmarkModalOpen,
  } = useSimulationStore();

  const isAnnealing = status === 'annealing' || fleetPlaying;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeOverlay === 'chaos' || activeOverlay === 'physics') {
          closeOverlays();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeOverlay, closeOverlays]);

  const assetLabel =
    domain === 'routing' ? 'Vehicles' : domain === 'warehouse' ? 'Hubs' : 'Docks';

  return (
    <footer className="relative shrink-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 md:px-4 py-2 flex flex-wrap items-center justify-between gap-2 select-none">
      {/* Popover Backdrop */}
      {(activeOverlay === 'chaos' || activeOverlay === 'physics') && (
        <div
          className="fixed inset-0 z-20 bg-black/15"
          onClick={closeOverlays}
          aria-hidden="true"
        />
      )}

      {/* Chaos Popover (anchored cleanly above the bottom bar) */}
      {activeOverlay === 'chaos' && (
        <div
          role="dialog"
          aria-label="Chaos Injection Controls"
          className="absolute bottom-full left-3 mb-2 z-30 w-[min(360px,calc(100vw-24px))] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 shadow-lg space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <DisruptionIcon className="h-3.5 w-3.5 text-[var(--accent-disruption)]" />
              <span className="font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                Chaos Injection
              </span>
            </div>
            <div className="flex items-center gap-2">
              {disruptions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearDisruptions();
                    closeOverlays();
                  }}
                  className="font-mono text-[10px] font-medium text-[var(--accent-disruption)] hover:underline cursor-pointer"
                >
                  Clear All ({disruptions.length})
                </button>
              )}
              <button
                type="button"
                onClick={closeOverlays}
                className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                aria-label="Close Chaos Tray"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {CHAOS_CARDS.map((card) => {
              const Icon = card.icon;
              const isArmed = armedChaosTool === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    toggleChaosTool(card.id);
                    closeOverlays();
                  }}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-md border p-2.5 text-left transition-colors cursor-pointer',
                    isArmed
                      ? 'border-[var(--accent-disruption)] bg-[var(--accent-disruption)]/10'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] hover:border-[var(--ink-muted)]'
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5 text-[var(--accent-disruption)]" />
                    <span className="font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                      {card.title}
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--ink-secondary)]">
                    {card.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Solver Controls Popover (anchored cleanly above the bottom bar) */}
      {activeOverlay === 'physics' && (
        <div
          role="dialog"
          aria-label="Solver Physics and Scale Controls"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 w-[min(460px,calc(100vw-24px))] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-lg space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-medium text-[var(--ink-primary)]">
              Solver Controls &amp; Scale
            </span>
            <button
              type="button"
              onClick={closeOverlays}
              className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              aria-label="Close Solver Controls"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-2">
            <TunnelingOscilloscope fullWidth />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-[var(--ink-secondary)]">Nodes</span>
                <span className="font-tabular font-medium text-[var(--ink-primary)]">
                  {params.nodeScale}
                </span>
              </div>
              <Slider
                value={[params.nodeScale]}
                min={20}
                max={500}
                step={5}
                onValueChange={(v) =>
                  updateParams({ nodeScale: Array.isArray(v) ? v[0] : v })
                }
                className="cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-[var(--ink-secondary)]">{assetLabel}</span>
                <span className="font-tabular font-medium text-[var(--ink-primary)]">
                  {params.assetCount}
                </span>
              </div>
              <Slider
                value={[params.assetCount]}
                min={4}
                max={32}
                step={1}
                onValueChange={(v) =>
                  updateParams({ assetCount: Array.isArray(v) ? v[0] : v })
                }
                className="cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-[var(--ink-secondary)]">Tunneling Γ</span>
                <span className="font-tabular font-medium text-[var(--accent-quantum)]">
                  {params.gamma.toFixed(2)}
                </span>
              </div>
              <Slider
                value={[params.gamma]}
                min={0}
                max={4}
                step={0.05}
                onValueChange={(v) =>
                  updateParams({ gamma: Array.isArray(v) ? v[0] : v })
                }
                className="cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-[var(--ink-secondary)]">Temp T</span>
                <span className="font-tabular font-medium text-[var(--accent-classical)]">
                  {params.temperature.toFixed(2)}
                </span>
              </div>
              <Slider
                value={[params.temperature]}
                min={0.01}
                max={2}
                step={0.01}
                onValueChange={(v) =>
                  updateParams({ temperature: Array.isArray(v) ? v[0] : v })
                }
                className="cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-hairline)]">
            <TactileSegmentedControl
              layoutId="fixed-bar-trotter"
              options={TROTTER_OPTIONS}
              value={params.trotterSlices}
              onChange={(trotterSlices) => updateParams({ trotterSlices })}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowGhosts(!showGhosts)}
                className={cn(
                  'inline-flex items-center gap-1.5 h-7 rounded-md border px-2 font-mono text-[10px] font-medium cursor-pointer',
                  showGhosts
                    ? 'border-[var(--accent-quantum)]/50 bg-[var(--bg-recessed)] text-[var(--accent-quantum)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-muted)]'
                )}
              >
                {showGhosts ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                <span>Ghosts</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeOverlays();
                  setBenchmarkModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-7 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 font-mono text-[10px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent-quantum)] cursor-pointer"
              >
                <BarChart3 className="h-3 w-3 text-[var(--accent-quantum)]" />
                <span>50→500 Bench</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Left Cluster: Run/Pause, Step, Reset */}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          onClick={isAnnealing ? pauseAnneal : igniteAnneal}
          className="h-8 gap-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] font-mono text-[11px] font-medium px-3 cursor-pointer transition-colors"
        >
          {isAnnealing ? (
            <>
              <Pause className="h-3.5 w-3.5 fill-current" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Run</span>
            </>
          )}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={stepSimulation}
          title="Step (+10 sweeps)"
          aria-label="Step"
          className="h-8 w-8 rounded-md border-[var(--border-hairline)] bg-[var(--bg-recessed)] cursor-pointer"
        >
          <StepForward className="h-3.5 w-3.5" />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={resetSimulation}
          title="Reset Simulation (R)"
          aria-label="Reset"
          className="h-8 w-8 rounded-md border-[var(--border-hairline)] bg-[var(--bg-recessed)] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Center Cluster: Chaos + Solver Controls + Live Physics Readout */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => toggleOverlay('chaos')}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 font-mono text-[11px] font-medium transition-colors cursor-pointer',
            activeOverlay === 'chaos' || disruptions.length > 0
              ? 'border-[var(--accent-disruption)]/60 bg-[var(--accent-disruption)]/10 text-[var(--accent-disruption)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)] hover:border-[var(--ink-muted)]'
          )}
        >
          <DisruptionIcon className="h-3.5 w-3.5 text-[var(--accent-disruption)]" />
          <span>Chaos</span>
          {disruptions.length > 0 && (
            <span className="font-tabular font-semibold">{disruptions.length}</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => toggleOverlay('physics')}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 font-mono text-[11px] font-medium transition-colors cursor-pointer',
            activeOverlay === 'physics'
              ? 'border-[var(--accent-quantum)] bg-[var(--accent-quantum)]/10 text-[var(--accent-quantum)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-primary)] hover:border-[var(--ink-muted)]'
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>Controls</span>
        </button>

        <div className="hidden lg:flex items-center gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2.5 h-8 font-tabular text-[11px] text-[var(--ink-secondary)]">
          <span>Γ={params.gamma.toFixed(2)}</span>
          <span>T={params.temperature.toFixed(2)}</span>
          <span>M={params.trotterSlices}</span>
        </div>
      </div>

      {/* Right Cluster: % Cost / Energy Delta + Telemetry Drawer Trigger */}
      <button
        type="button"
        onClick={() => toggleOverlay('telemetry')}
        className={cn(
          'inline-flex h-8 items-center gap-2 rounded-md border px-3 font-tabular text-[11px] font-medium transition-colors cursor-pointer',
          activeOverlay === 'telemetry'
            ? 'border-[var(--accent-ground)] bg-[var(--accent-ground)]/15 text-[var(--accent-ground)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--accent-ground)] hover:border-[var(--accent-ground)]/60'
        )}
        title="Open Full Telemetry Inspector"
      >
        <Activity className="h-3.5 w-3.5" />
        <TabularCounter
          value={telemetry.energyReductionPct}
          decimals={1}
          prefix="−"
          suffix="% Cost"
          placeholder="—% Cost"
        />
      </button>
    </footer>
  );
}
