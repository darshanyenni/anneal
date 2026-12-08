import { motion } from 'framer-motion';
import type { OptimizationDomain } from '@/types/simulation';
import { cn } from '@/lib/utils';

interface DomainTabItem {
  id: OptimizationDomain;
  code: string;
  label: string;
}

const DOMAIN_TABS: DomainTabItem[] = [
  { id: 'routing', code: '01', label: 'ROUTE FIELD' },
  { id: 'warehouse', code: '02', label: 'HUB LATTICE' },
  { id: 'scheduling', code: '03', label: 'WAVE SCHEDULE' },
];

interface SlidingDomainTabsProps {
  value: OptimizationDomain;
  onChange: (domain: OptimizationDomain) => void;
}

export function SlidingDomainTabs({ value, onChange }: SlidingDomainTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Optimization Domain"
      className="relative inline-flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-0.5"
    >
      {DOMAIN_TABS.map((tab) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn(
              'relative z-10 flex items-center gap-1 2xl:gap-1.5 rounded-[4px] px-2 2xl:px-2.5 py-1 text-[10px] 2xl:text-[11px] font-medium tracking-[0.03em] 2xl:tracking-[0.04em] transition-colors select-none cursor-pointer whitespace-nowrap',
              active
                ? 'text-[var(--ink-primary)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            )}
          >
            {active && (
              <motion.span
                layoutId="domain-tab-pill"
                transition={{
                  type: 'spring',
                  stiffness: 420,
                  damping: 32,
                  mass: 0.8,
                }}
                className="absolute inset-0 -z-10 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[0_1px_2px_rgba(17,19,21,0.06)]"
              />
            )}
            <span className="font-tabular text-[10px] text-[var(--ink-muted)]">
              {tab.code}
            </span>
            <span className="font-mono">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
