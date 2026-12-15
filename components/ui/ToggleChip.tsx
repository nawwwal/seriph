'use client';

import { Toggle as SdkToggle } from '@ui-sdk/react/toggle';
import type { ComponentPropsWithoutRef } from 'react';
import { buttonClassName, type ButtonSize } from './buttonStyles';
import { cn } from '@/lib/utils/cn';

type SdkToggleProps = ComponentPropsWithoutRef<typeof SdkToggle>;

export interface ToggleChipProps extends Omit<SdkToggleProps, 'className'> {
  size?: ButtonSize;
  className?: string;
}

export function ToggleChip({ size = 'filterTiny', className, ...props }: ToggleChipProps) {
  return (
    <SdkToggle
      className={cn(
        buttonClassName({ size, tone: 'plain' }),
        'data-[pressed]:bg-[var(--ink)] data-[pressed]:text-[var(--paper)]',
        className,
      )}
      {...props}
    />
  );
}
