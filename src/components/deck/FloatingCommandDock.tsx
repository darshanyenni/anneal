import { useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BarChart3,
  Eye,
  EyeOff,
  Flame,
  Pause,
  Pin,
  PinOff,
  Play,
  RotateCcw,
  SlidersHorizontal,
  StepForward,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { TabularCounter } from '@/components/custom/TabularCounter';
import { TactileSegmentedControl } from '@/components/custom/TactileSegmentedControl';
import { TunnelingOscilloscope } from '@/components/deck/TunnelingOscilloscope';
import { Slider } from '@/components/ui/slider';
import { ANNEAL_SPRING, useSimulationStore } from '@/store/useSimulationStore';
import type { ChaosTool } from '@/types/simulation';
import { cn } from '@/lib/utils';

const TROTTER_OPTIONS: { value: 4 | 8 | 16; label: string }[] = [
  { value: 4, label: 'M=4' },
  { value: 8, label: 'M=8' },
  { value: 16, label: 'M=16' },
];

const CHAOS_CARDS: {
  id: ChaosTool;
  title: string;
  desc: string;
  icon: typeof Waves;
}[] = [
  {
    id: 'flood_corridor',
    title: 'Flood Corridor',
    desc: '2.8× corridor edge penalty',
    icon: Waves,
  },
  {
    id: 'hub_outage',
    title: 'Hub Outage',
    desc: 'Disables nearby regional hubs',
    icon: Zap,
  },
  {
    id: 'demand_spike',
    title: '3x Demand Spike',
    desc: 'Triples local node demand',
    icon: Flame,
  },
  {
    id: 'dock_strike',
    title: 'Dock Strike',
    desc: 'Halts active port dock',
    icon: AlertTriangle,
  },
];

const ASSET_LABEL_BY_DOMAIN = {
  routing: 'Fleet Vehicles',
  warehouse: 'Active Hubs',
  scheduling: 'Loading Docks',
} as const;

export function FloatingCommandDock() {
  const {
    domain,
    status,
    fleetPlaying,
    params,
    updateParams,
    telemetry,
    activeOverlay,
    toggleOverlay,
    closeOverlays,
    setActiveOverlay,
    igniteAnneal,
    pauseAnneal,
    resetSimulation,
    stepSimulation,
    disruptions,
    toggleChaosTool,
    removeDisruption,
    clearDisruptions,
    showGhosts,
    setShowGhosts,
    oscilloscopePinned,
    setOscilloscopePinned,
    phaseCurtain,
    setPhaseCurtain,
  } = useSimulationStore();

  const dockWrapperRef = useRef<HTMLDivElement>(null);
  const isAnnealing = status === 'annealing' || fleetPlaying;
  const showViewSwitcher = activeOverlay === 'none';

  return (
    <>
      {/* Click-outside dismiss layer for Floating Chaos / Physics popovers */}
      <AnimatePresence>
        {(activeOverlay === 'chaos' || activeOverlay === 'physics') && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={closeOverlays}
            className="fixed inset-0 z-30"
          />
        )}
      </AnimatePresence>

      {/* Optional Pinned Desktop Corner Oscilloscope (>= 1280px) */}
      {oscilloscopePinned && activeOverlay !== 'physics' && (
        <div className="hidden xl:block fixed bottom-4 right-4 z-30 shadow-lg rounded-lg">
          <TunnelingOscilloscope />
        </div>
      )}

      {/* Anchored Floating Command Dock Container */}
      <div
        ref={dockWrapperRef}
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-2 max-w-[calc(100vw-24px)] select-none pointer-events-none"
      >
        {/* Floating Chaos Tray (Popover above dock) */}
        <AnimatePresence>
          {activeOverlay === 'chaos' && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={ANNEAL_SPRING}
              className="pointer-events-auto w-[min(420px,calc(100vw-24px))] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 backdrop-blur-xl p-3.5 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-[var(--accent-classical)]" />
                  <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--ink-primary)] uppercase">
                    Chaos Injection Tray
                  </span>
                </div>
                {disruptions.length > 0 && (
                  <button
                    type="button"
                    onClick={clearDisruptions}
                    className="font-mono text-[10px] font-semibold text-[var(--accent-classical)] hover:underline cursor-pointer"
                  >
                    Clear All ({disruptions.length})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {CHAOS_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => toggleChaosTool(card.id)}
                      className="group rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/80 hover:border-[var(--accent-classical)] hover:bg-[var(--accent-classical)]/8 p-2.5 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <Icon className="h-3.5 w-3.5 text-[var(--accent-classical)] shrink-0" />
                        <span className="font-mono text-[11px] font-semibold text-[var(--ink-primary)]">
                          {card.title}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[9px] text-[var(--ink-secondary)]">
                        {card.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              {disruptions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--border-hairline)]">
                  {disruptions.map((d) => (
                    <span
                      key={d.id}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-classical)]/40 bg-[var(--accent-classical)]/10 px-2 py-0.5 font-tabular text-[9px] text-[var(--accent-classical)]"
                    >
                      <span>{d.label}</span>
                      <button
                        type="button"
                        onClick={() => removeDisruption(d.id)}
                        aria-label={`Remove ${d.label}`}
                        className="hover:opacity-75 cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Physics & Scale Popover (Above dock) */}
        <AnimatePresence>
          {activeOverlay === 'physics' && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={ANNEAL_SPRING}
              className="pointer-events-auto w-[min(460px,calc(100vw-24px))] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 backdrop-blur-xl p-3.5 shadow-2xl space-y-3 max-h-[68vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-quantum)]" />
                  <span className="font-mono text-[10px] font-semibold tracking-[0.06em] text-[var(--ink-primary)] uppercase">
                    Physics &amp; Network Scale
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOscilloscopePinned(!oscilloscopePinned)}
                    title="Pin Oscilloscope to Corner (Desktop)"
                    className="hidden xl:inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    {oscilloscopePinned ? (
                      <PinOff className="h-2.5 w-2.5" />
                    ) : (
                      <Pin className="h-2.5 w-2.5" />
                    )}
                    <span>{oscilloscopePinned ? 'UNPIN' : 'PIN'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={closeOverlays}
                    aria-label="Close Physics Controls"
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Embedded Live Tunneling Oscilloscope */}
              <div className="w-full">
                <TunnelingOscilloscope fullWidth />
              </div>

              {/* Network Scale Section */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/70 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] font-semibold tracking-[0.06em] text-[var(--ink-secondary)] uppercase">
                    Network Scale
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveOverlay('benchmark')}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[9px] font-semibold text-[var(--accent-quantum)] hover:border-[var(--accent-quantum)] cursor-pointer"
                  >
                    <BarChart3 className="h-2.5 w-2.5" />
                    <span>Run 50→500 Benchmark</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="text-[var(--ink-secondary)]">Nodes</span>
                      <span className="font-tabular font-semibold text-[var(--ink-primary)]">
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
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="text-[var(--ink-secondary)]">
                        {ASSET_LABEL_BY_DOMAIN[domain]}
                      </span>
                      <span className="font-tabular font-semibold text-[var(--ink-primary)]">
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
                  </div>
                </div>
              </div>

              {/* Quantum Physics Section */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/70 p-3 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="text-[var(--ink-secondary)]">Tunneling Γ</span>
                      <span className="font-tabular font-semibold text-[var(--accent-quantum)]">
                        {params.gamma.toFixed(2)}
                      </span>
                    </div>
                    <Slider
                      value={[params.gamma]}
                      min={0}
                      max={4}
                      step={0.05}
                      onValueChange={(val) => {
                        const next = Array.isArray(val) ? val[0] : val;
                        updateParams({ gamma: next });
                      }}
                      className="cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="text-[var(--ink-secondary)]">Temp T</span>
                      <span className="font-tabular font-semibold text-[var(--accent-classical)]">
                        {params.temperature.toFixed(2)}
                      </span>
                    </div>
                    <Slider
                      value={[params.temperature]}
                      min={0.01}
                      max={2}
                      step={0.01}
                      onValueChange={(val) => {
                        const next = Array.isArray(val) ? val[0] : val;
                        updateParams({ temperature: next });
                      }}
                      className="cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-hairline)]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[9px] text-[var(--ink-secondary)] uppercase">
                      Replicas M
                    </span>
                    <TactileSegmentedControl
                      layoutId="physics-trotter-pill"
                      options={TROTTER_OPTIONS}
                      value={params.trotterSlices}
                      onChange={(trotterSlices) => updateParams({ trotterSlices })}
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={stepSimulation}
                      className="inline-flex items-center gap-1 h-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono text-[10px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                    >
                      <StepForward className="h-3 w-3" />
                      <span>STEP</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowGhosts(!showGhosts)}
                      className={cn(
                        'inline-flex items-center gap-1 h-7 rounded border px-2 font-mono text-[10px] font-semibold cursor-pointer transition-colors',
                        showGhosts
                          ? 'border-[var(--accent-quantum)]/50 bg-[var(--bg-surface)] text-[var(--accent-quantum)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                      )}
                    >
                      {showGhosts ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      <span>Ghosts</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sleek 3-Pill View Switcher (Classical | Split | Quantum) above dock */}
        {showViewSwitcher && (
          <div className="pointer-events-auto inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/85 backdrop-blur-md p-0.5 shadow-sm">
            {[
              { label: 'Classical', pct: 95 },
              { label: 'Split', pct: 50 },
              { label: 'Quantum', pct: 5 },
            ].map((preset) => {
              const active = Math.abs(phaseCurtain - preset.pct) < 4;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setPhaseCurtain(preset.pct)}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--bg-recessed)] text-[var(--ink-primary)] font-semibold'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Signature Floating Glass Command Capsule (5 Primary Controls) */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/88 backdrop-blur-xl px-2 py-1.5 shadow-xl">
          {/* 1. Primary RUN / PAUSE Spring Button */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={ANNEAL_SPRING}
            onClick={isAnnealing ? pauseAnneal : igniteAnneal}
            className="relative inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-quantum)] hover:opacity-95 px-3.5 sm:px-4 font-mono text-[11px] font-semibold text-white shadow-sm cursor-pointer shrink-0"
          >
            {isAnnealing && (
              <span className="absolute inset-0 rounded-full animate-pulse bg-white/15 pointer-events-none" />
            )}
            {isAnnealing ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>{isAnnealing ? 'PAUSE' : 'RUN'}</span>
          </motion.button>

          {/* 2. RESET Icon Button */}
          <button
            type="button"
            onClick={resetSimulation}
            title="Reset Simulation (R)"
            aria-label="Reset Simulation"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/80 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)] transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          {/* 3. CHAOS ⚡ Trigger Pill */}
          <button
            type="button"
            onClick={() => toggleOverlay('chaos')}
            className={cn(
              'inline-flex h-9 items-center gap-1 rounded-full border px-2.5 sm:px-3 font-mono text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer shrink-0',
              activeOverlay === 'chaos' || disruptions.length > 0
                ? 'border-[var(--accent-classical)]/60 bg-[var(--accent-classical)]/10 text-[var(--accent-classical)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)]/80 text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)]'
            )}
          >
            <Zap className="h-3.5 w-3.5 text-[var(--accent-classical)]" />
            <span className="hidden sm:inline">CHAOS</span>
            {disruptions.length > 0 && (
              <span className="font-tabular text-[10px] font-bold">
                {disruptions.length}
              </span>
            )}
          </button>

          {/* 4. CONTROLS / PHYSICS Toggle Pill */}
          <button
            type="button"
            onClick={() => toggleOverlay('physics')}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 sm:px-3 font-mono text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer shrink-0',
              activeOverlay === 'physics'
                ? 'border-[var(--accent-quantum)] bg-[var(--accent-quantum)]/12 text-[var(--accent-quantum)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)]/80 text-[var(--ink-primary)] hover:bg-[var(--bg-recessed)]'
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">CONTROLS</span>
          </button>

          {/* 5. Live Impact Readout Pill (Telemetry Trigger) */}
          <button
            type="button"
            onClick={() => toggleOverlay('telemetry')}
            className={cn(
              'inline-flex h-9 items-center gap-1 rounded-full border px-2.5 sm:px-3 font-tabular text-[10px] sm:text-[11px] font-semibold transition-colors cursor-pointer shrink-0',
              activeOverlay === 'telemetry'
                ? 'border-[var(--accent-ground)] bg-[var(--accent-ground)]/15 text-[var(--accent-ground)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)]/80 text-[var(--accent-ground)] hover:bg-[var(--bg-recessed)]'
            )}
            title="Open Telemetry Inspector"
          >
            <TabularCounter
              value={telemetry.energyReductionPct}
              decimals={1}
              prefix="−"
              suffix="% COST"
              placeholder="—"
            />
          </button>
        </div>
      </div>
    </>
  );
}
