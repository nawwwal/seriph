'use client';

import {
  SegmentedControl as SdkSegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control';
import { cn } from '@/lib/utils/cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  size?: 'xs' | 'sm';
  className?: string;
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  size = 'sm',
  className,
}: SegmentedControlProps<T>) {
  const itemPad = size === 'xs' ? 'px-2 py-1 text-xs' : 'px-2.5 py-1 text-xs';

  return (
    <SdkSegmentedControl
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T);
      }}
      className={cn(
        'relative isolate inline-flex items-center rule rounded-[var(--radius)] bg-[var(--paper)]',
        className,
      )}
    >
      <SegmentedControlIndicator
        className="pointer-events-none absolute z-0 bg-[var(--ink)] transition-[top,left,width,height] duration-150 ease-out data-[activation-direction=none]:transition-none"
        style={{
          top: 'var(--segmented-control-indicator-top)',
          left: 'var(--segmented-control-indicator-left)',
          width: 'var(--segmented-control-indicator-width)',
          height: 'var(--segmented-control-indicator-height)',
        }}
      />
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className={cn(
            'relative z-10 font-bold uppercase transition-colors theme-focus-ring cursor-pointer disabled:cursor-not-allowed disabled:opacity-40',
            'data-[checked]:text-[var(--paper)] text-[var(--ink)]',
            itemPad,
          )}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SdkSegmentedControl>
  );
}
