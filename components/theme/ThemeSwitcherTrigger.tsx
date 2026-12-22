'use client';

import { PopoverTrigger } from '@/components/ui/Popover';
import { usePrefersReducedMotion } from '@/lib/motion/usePrefersReducedMotion';
import type { ThemeMeta } from '@/lib/theme/themeMeta';
import { cn } from '@/lib/utils/cn';
import ThemeSwatch from './ThemeSwatch';

interface ThemeSwitcherTriggerProps {
  open: boolean;
  current: ThemeMeta;
}

export default function ThemeSwitcherTrigger({ open, current }: ThemeSwitcherTriggerProps) {
  const reduceMotion = usePrefersReducedMotion();

  return (
    <PopoverTrigger
      aria-label={`Theme ${current.label}`}
      className="theme-focus-ring theme-trigger-button inline-flex h-7 items-center gap-1.5 rounded-[var(--radius)] bg-transparent px-1 text-left text-[var(--ink)]"
    >
      <span
        className={cn(
          'inline-flex items-center gap-1.5',
          !reduceMotion && 'theme-trigger-motion',
          open && !reduceMotion && 'theme-trigger-wiggle',
        )}
      >
        <ThemeSwatch theme={current.value} size="chip" />
        <span
          className="hidden sm:inline text-xs uppercase tracking-wide"
          style={{
            fontFamily: 'var(--font-league-spartan), system-ui, sans-serif',
            fontVariationSettings: "'wght' 700",
            fontWeight: 700,
          }}
        >
          {current.label}
        </span>
      </span>
    </PopoverTrigger>
  );
}
