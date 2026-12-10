import { motion } from 'framer-motion';
import { ANNEAL_SPRING } from '@/store/useSimulationStore';
import type { OptimizationDomain } from '@/types/simulation';
import { cn } from '@/lib/utils';

interface DomainTabItem {
  id: OptimizationDomain;
  code: string;
  label: string;
  mobileLabel: string;
}

const DOMAIN_TABS: DomainTabItem[] = [
  { id: 'routing', code: '01', label: 'Route', mobileLabel: '01 Route' },
  { id: 'warehouse', code: '02', label: 'Hubs', mobileLabel: '02 Hubs' },
  { id: 'scheduling', code: '03', label: 'Schedule', mobileLabel: '03 Schedule' },
];

interface SlidingDomainTabsProps {
  value: OptimizationDomain;
  onChange: (domain: OptimizationDomain) => void;
  fullWidth?: boolean;
  layoutId?: string;
}

export function SlidingDomainTabs({
  value,
  onChange,
  fullWidth = false,
  layoutId = 'domain-tab-pill',
}: SlidingDomainTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Optimization Domain"
      className={cn(
        'relative items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-recessed)]/90 p-0.5',
        fullWidth ? 'grid grid-cols-3 w-full' : 'inline-flex'
      )}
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
              'relative z-10 flex items-center justify-center gap-1.5 rounded-[6px] font-mono font-medium transition-colors select-none cursor-pointer whitespace-nowrap',
              fullWidth
                ? 'h-8 px-2 text-[11px]'
                : 'px-3 py-1.5 text-[11px]',
              active
                ? 'text-[var(--ink-primary)] font-semibold'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={ANNEAL_SPRING}
                className="absolute inset-0 -z-10 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xs"
              />
            )}
            {fullWidth ? (
              <span>{tab.mobileLabel}</span>
            ) : (
              <>
                <span className="font-tabular text-[10px] text-[var(--ink-muted)]">
                  {tab.code}
                </span>
                <span>{tab.label}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
