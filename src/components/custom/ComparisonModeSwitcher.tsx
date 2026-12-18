import { useSimulationStore } from '@/store/useSimulationStore';
import type { ComparisonMode } from '@/types/simulation';
import { cn } from '@/lib/utils';

const MODES: Array<{ id: ComparisonMode; label: string }> = [
  { id: 'classical', label: 'Classical' },
  { id: 'split', label: 'Split' },
  { id: 'quantum', label: 'Quantum' },
];

export function ComparisonModeSwitcher() {
  const comparisonMode = useSimulationStore((s) => s.comparisonMode);
  const setComparisonMode = useSimulationStore((s) => s.setComparisonMode);

  return (
    <div
      role="group"
      aria-label="Comparison View Mode"
      className="inline-flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-0.5 shrink-0 select-none"
    >
      {MODES.map((m) => {
        const active = comparisonMode === m.id;
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={active}
            onClick={() => setComparisonMode(m.id)}
            className={cn(
              'px-2.5 py-1 rounded font-mono text-[11px] font-medium transition-colors cursor-pointer',
              active
                ? m.id === 'classical'
                  ? 'bg-[#F97316]/18 text-[#F97316] border border-[#F97316]/45 shadow-xs'
                  : m.id === 'quantum'
                    ? 'bg-[#2563EB] text-[#FFFFFF] border border-[#2563EB] shadow-xs'
                    : 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-transparent'
            )}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}
