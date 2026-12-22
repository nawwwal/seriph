'use client';

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { buildBodyDepthMotion } from '@/lib/motion/buildBodyDepthVariants';
import { usePrefersReducedMotion } from '@/lib/motion/usePrefersReducedMotion';
import { useWorkspaceNav } from '@/components/motion/WorkspaceNavContext';
import { useShellMotionParams } from '@/components/motion/ShellMotionParamsContext';
import { cn } from '@/lib/utils/cn';

/**
 * Enter-only body depth (single route tree — no exit stack / no ghost catalogue).
 */
export function MotionBody({ children }: { children: ReactNode }) {
  const reduce = usePrefersReducedMotion();
  const nav = useWorkspaceNav();
  const params = useShellMotionParams();

  const bodyMotion = useMemo(
    () =>
      buildBodyDepthMotion(nav, {
        exitMs: params.timing.exitMs,
        enterMs: params.timing.enterMs,
        enterDelayMs: params.timing.enterDelayMs,
      }),
    [
      nav,
      params.timing.exitMs,
      params.timing.enterMs,
      params.timing.enterDelayMs,
    ],
  );

  if (reduce || !bodyMotion) {
    return (
      <div className="h-full min-h-0 min-w-0 w-full max-w-full overflow-auto">
        {children}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'h-full min-h-0 min-w-0 w-full max-w-full overflow-auto',
        bodyMotion.className,
      )}
      style={bodyMotion.style}
    >
      {children}
    </div>
  );
}

export function MotionSlot({
  show,
  id,
  className,
  children,
  delayEnter = false,
}: {
  show: boolean;
  id: string;
  className?: string;
  children: ReactNode;
  delayEnter?: boolean;
}) {
  const reduce = usePrefersReducedMotion();
  const params = useShellMotionParams();
  if (!show) return null;

  const duration = Math.min(0.18, params.timing.enterMs / 1000);
  const delay = delayEnter ? params.timing.actionsDelayMs / 1000 : 0;

  return (
    <div
      key={id}
      className={cn(className, !reduce && 'shell-slot-enter')}
      style={
        !reduce
          ? ({
              '--shell-slot-duration': `${duration}s`,
              '--shell-slot-delay': `${delay}s`,
            } as CSSProperties)
          : undefined
      }
    >
      {children}
    </div>
  );
}
