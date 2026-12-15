'use client';

import type { ReactNode } from 'react';
import { Slider } from '@/components/ui/Slider';

interface TypePlaygroundRangeProps {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit?: string;
  ariaValueText?: string;
  onChange: (value: number) => void;
  valuePrefix?: ReactNode;
}

export default function TypePlaygroundRange(props: TypePlaygroundRangeProps) {
  return <Slider {...props} />;
}
