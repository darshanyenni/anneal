import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
}

interface TactileSegmentedControlProps<T extends string | number> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  className?: string;
}

export function TactileSegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  layoutId,
  className,
}: TactileSegmentedControlProps<T>) {
  return (
    <div
      className={cn(
        'relative inline-flex items-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              'relative z-10 px-2 py-0.5 font-tabular text-[11px] font-medium transition-colors cursor-pointer select-none',
              active
                ? 'text-[var(--ink-primary)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{
                  type: 'spring',
                  stiffness: 420,
                  damping: 32,
                  mass: 0.75,
                }}
                className="absolute inset-0 -z-10 rounded-[3px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[0_1px_1px_rgba(17,19,21,0.06)]"
              />
            )}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
