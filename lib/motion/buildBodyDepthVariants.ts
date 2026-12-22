import type { CSSProperties } from 'react';
import type { WorkspaceNav } from '@/lib/motion/workspaceNavDirection';

export type DepthDialValues = {
  awayZ: number;
  nearZ: number;
  scaleAway: number;
  scaleNear: number;
};

export type TimingDialValues = {
  exitMs: number;
  enterMs: number;
  enterDelayMs: number;
};

export type BodyDepthMotion = {
  className: string;
  style: CSSProperties;
};

/** Build GPU-only vertical enter CSS metadata (no 3D perspective/reflow). */
export function buildBodyDepthMotion(
  nav: WorkspaceNav,
  timing: TimingDialValues,
): BodyDepthMotion | null {
  if (nav === 'cross') return null;

  const enterSec = Math.min(0.2, (timing.enterMs || 160) / 1000);
  const delaySec = Math.max(0, timing.enterDelayMs / 1000);
  const className = nav === 'forward' ? 'shell-body-enter-forward' : 'shell-body-enter-back';

  return {
    className,
    style: {
      '--shell-body-duration': `${enterSec}s`,
      '--shell-body-delay': `${delaySec}s`,
    } as CSSProperties,
  };
}
