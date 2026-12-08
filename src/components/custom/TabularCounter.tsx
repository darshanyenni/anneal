import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

interface TabularCounterProps {
  value: number | null;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  placeholder?: string;
  className?: string;
}

export function TabularCounter({
  value,
  decimals = 1,
  suffix = '',
  prefix = '',
  placeholder = '—',
  className,
}: TabularCounterProps) {
  const [display, setDisplay] = useState<number | null>(value);
  const currentRef = useRef<number | null>(value);

  useEffect(() => {
    if (value === null) {
      currentRef.current = null;
      setDisplay(null);
      return;
    }
    const start = currentRef.current ?? value;
    const diff = value - start;
    if (Math.abs(diff) < 1e-6) {
      currentRef.current = value;
      setDisplay(value);
      return;
    }
    const duration = 220;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      let next = start + diff * eased;
      if (value >= 0 && next < 0) next = 0;
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        currentRef.current = value;
        setDisplay(value);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  if (display === null) {
    return (
      <span className={cn('font-tabular text-[var(--ink-muted)]', className)}>
        {placeholder}
      </span>
    );
  }

  return (
    <span className={cn('font-tabular', className)}>
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}
