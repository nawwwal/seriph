'use client';

import { SegmentedControl } from '@/components/ui/SegmentedControl';

export default function TypePlaygroundUnitToggle<T extends string>({
  modes,
  value,
  onChange,
  label,
  format = (mode) => mode,
}: {
  modes: readonly T[];
  value: T;
  onChange: (mode: T) => void;
  label: string;
  format?: (mode: T) => string;
}) {
  return (
    <SegmentedControl
      label={label}
      value={value}
      options={modes.map((mode) => ({ value: mode, label: format(mode) }))}
      onChange={onChange}
      size="xs"
    />
  );
}
