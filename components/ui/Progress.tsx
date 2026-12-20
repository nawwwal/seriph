'use client';

import {
  Progress as SdkProgress,
  ProgressIndicator,
  ProgressTrack,
} from '@ui-sdk/react/progress';
import { cn } from '@/lib/utils/cn';

export function Progress({
  value,
  label,
  className,
}: {
  value?: number | null;
  label: string;
  className?: string;
}) {
  return (
    <SdkProgress value={value ?? null} aria-label={label} className={cn('w-full', className)}>
      <ProgressTrack className="h-1.5 w-full overflow-hidden bg-[var(--control-track)]">
        <ProgressIndicator className="h-full bg-[var(--ink)] transition-[width] duration-200 ease-out motion-reduce:transition-none data-[indeterminate]:w-1/3 data-[indeterminate]:animate-pulse motion-reduce:data-[indeterminate]:animate-none" />
      </ProgressTrack>
    </SdkProgress>
  );
}
