import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import { TactileSegmentedControl } from '@/components/custom/TactileSegmentedControl';
import { TunnelingOscilloscope } from '@/components/deck/TunnelingOscilloscope';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { useSimulationStore } from '@/store/useSimulationStore';

const TROTTER_OPTIONS: { value: 4 | 8 | 16; label: string }[] = [
  { value: 4, label: 'M=4' },
  { value: 8, label: 'M=8' },
  { value: 16, label: 'M=16' },
];

const SHORTCUTS = [
  { key: 'SPACE', desc: 'Ignite / Pause anneal' },
  { key: 'S', desc: 'Step 10 sweeps' },
  { key: 'R', desc: 'Reset simulation' },
  { key: '1 / 2 / 3', desc: 'Switch domain mode' },
  { key: 'G', desc: 'Toggle Trotter ghosts' },
  { key: 'A', desc: 'Toggle AI Architect' },
  { key: 'ESC', desc: 'Disarm chaos / close' },
] as const;

export function BottomAnnealingDeck() {
  const {
    status,
    params,
    updateParams,
    igniteAnneal,
    pauseAnneal,
    resetSimulation,
    stepSimulation,
  } = useSimulationStore();

  const [helpOpen, setHelpOpen] = useState(false);
  const isAnnealing = status === 'annealing';

  useEffect(() => {
    if (!helpOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHelpOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [helpOpen]);

  return (
    <footer className="md:h-[112px] shrink-0 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 2xl:px-3.5 py-2 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 2xl:gap-3 select-none z-30 relative">
      {/* Left: Tactile Primary Action Cluster */}
      <div className="flex items-center gap-1.5 2xl:gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-1.5 2xl:p-2 shrink-0">
        <Button
          type="button"
          onClick={igniteAnneal}
          className="h-9 gap-1.5 rounded-[4px] bg-[var(--accent-quantum)] hover:opacity-90 text-white font-mono text-[11px] font-semibold tracking-[0.04em] px-2.5 2xl:px-3.5 shadow-xs cursor-pointer active:translate-y-[0.5px]"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>{isAnnealing ? 'ANNEALING...' : 'IGNITE ANNEAL'}</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={pauseAnneal}
          title="Pause (Space)"
          aria-label="Pause"
          className="h-9 w-9 rounded-[4px] border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
        >
          <Pause className="h-3.5 w-3.5" />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={stepSimulation}
          title="Step (S)"
          aria-label="Step"
          className="h-9 w-9 rounded-[4px] border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
        >
          <StepForward className="h-3.5 w-3.5" />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={resetSimulation}
          title="Reset (R)"
          aria-label="Reset"
          className="h-9 w-9 rounded-[4px] border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Center-Left: Precision Dual Physics Scrubbers & Trotter Slices */}
      <div className="order-3 md:order-none w-full md:w-auto flex items-center justify-between md:justify-start gap-2 md:gap-3 2xl:gap-4 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 md:px-2.5 2xl:px-3.5 py-1.5 md:py-2 shrink-0">
        {/* Transverse Field Γ */}
        <div className="flex-1 min-w-[78px] md:flex-none md:w-[118px] 2xl:w-[144px] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
              Transverse Field Γ
            </span>
            <span className="font-tabular text-[11px] font-semibold text-[var(--accent-quantum)]">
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
          <div className="flex justify-between font-tabular text-[9px] text-[var(--ink-muted)]">
            <span>0.00</span>
            <span>2.00</span>
            <span>4.00</span>
          </div>
        </div>

        <div className="h-10 w-[1px] bg-[var(--border-hairline)]" />

        {/* Thermal Temp T */}
        <div className="flex-1 min-w-[78px] md:flex-none md:w-[118px] 2xl:w-[144px] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
              Thermal Temp T
            </span>
            <span className="font-tabular text-[11px] font-semibold text-[var(--accent-classical)]">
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
          <div className="flex justify-between font-tabular text-[9px] text-[var(--ink-muted)]">
            <span>0.01</span>
            <span>1.00</span>
            <span>2.00</span>
          </div>
        </div>

        <div className="h-10 w-[1px] bg-[var(--border-hairline)]" />

        {/* Trotter Slices M */}
        <div className="space-y-1.5">
          <div className="font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
            Trotter Slices M
          </div>
          <TactileSegmentedControl
            layoutId="trotter-slices-pill"
            options={TROTTER_OPTIONS}
            value={params.trotterSlices}
            onChange={(trotterSlices) => updateParams({ trotterSlices })}
          />
        </div>
      </div>

      {/* Right: Live 1D Energy Barrier Tunneling Oscilloscope + [?] Shortcuts Trigger */}
      <div className="order-2 md:order-none flex items-center gap-2 shrink-0">
        <TunnelingOscilloscope />

        <div className="relative">
          <button
            type="button"
            onClick={() => setHelpOpen((o) => !o)}
            aria-label="Keyboard Shortcuts"
            title="Instrument Keyboard Shortcuts"
            className="h-7 px-1.5 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] font-mono text-[10px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--ink-muted)] cursor-pointer"
          >
            [?]
          </button>

          {helpOpen && (
            <div
              onMouseLeave={() => setHelpOpen(false)}
              className="absolute right-0 bottom-9 w-60 rounded-[5px] border border-[var(--ink-primary)] bg-[var(--bg-surface)] p-2.5 shadow-lg z-50"
            >
              <div className="font-mono text-[9px] font-semibold tracking-[0.06em] text-[var(--ink-secondary)] uppercase mb-1.5">
                Instrument Shortcuts
              </div>
              <div className="space-y-1">
                {SHORTCUTS.map((s) => (
                  <div
                    key={s.key}
                    className="flex items-center justify-between gap-2 font-mono text-[10px]"
                  >
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--ink-primary)]">
                      {s.key}
                    </span>
                    <span className="text-[var(--ink-secondary)] text-right">
                      {s.desc}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
