'use client';

import type { CSSProperties, ReactNode } from 'react';
import { usePrefersReducedMotion } from '@/lib/motion/usePrefersReducedMotion';
import { cn } from '@/lib/utils/cn';

type Move = { duration: number; ease?: [number, number, number, number] };

/** Fixed-width sidebar rail using GPU-only transform + opacity (zero width/flexBasis reflow). */
export function MotionRail({
  open,
  className,
  children,
  move,
}: {
  open: boolean;
  className?: string;
  children: ReactNode;
  move: Move;
}) {
  const reduce = usePrefersReducedMotion();
  if (!open) return null;

  const duration = reduce ? 0 : Math.min(0.18, move.duration ?? 0.16);
  const animateEnter = !reduce && duration > 0;

  return (
    <aside
      data-app-sidebar
      data-alphabet-rail
      className={cn(
        'min-w-0 w-[var(--shell-rail-width)] shrink-0 overflow-hidden border-b border-[var(--ink)] bg-[var(--paper)] lg:border-b-0 lg:border-r',
        animateEnter && 'shell-rail-enter',
        className,
      )}
      style={
        animateEnter
          ? ({ '--shell-rail-duration': `${duration}s` } as CSSProperties)
          : undefined
      }
    >
      <div className="h-full min-h-0 w-full">
        {children}
      </div>
    </aside>
  );
}
