'use client';

import { ArrowUpDown, Check, ChevronDown } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import type { CatalogSort, CatalogSortOption } from '@/lib/search/catalogSort';

interface CatalogSortSelectProps {
  value: CatalogSort;
  options: readonly CatalogSortOption[];
  onChange: (value: CatalogSort) => void;
  label?: string;
  triggerClassName?: string;
}

export function CatalogSortSelect({
  value,
  options,
  onChange,
  label = 'Sort',
  triggerClassName,
}: CatalogSortSelectProps) {
  return (
    <Select
      items={options.map((o) => ({ value: o.value, label: o.label }))}
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as CatalogSort);
      }}
    >
      <SelectLabel className="sr-only">{label}</SelectLabel>
      <SelectTrigger
        className={`inline-flex h-8 w-full min-w-0 items-center justify-between gap-1.5 rule rounded-[var(--radius)] bg-[var(--paper)] px-2.5 text-xs font-bold uppercase text-[var(--ink)] theme-focus-ring ${triggerClassName ?? ''}`}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <ArrowUpDown size={12} className="shrink-0 opacity-65" aria-hidden="true" />
          <SelectValue className="truncate" />
        </span>
        <ChevronDown size={14} className="shrink-0 opacity-65" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent sideOffset={6} className="min-w-[var(--anchor-width)] p-1">
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            label={option.label}
            className="flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sharp)] px-2.5 py-1.5 text-xs font-bold uppercase outline-none data-[highlighted]:bg-[var(--ink)] data-[highlighted]:text-[var(--paper)]"
          >
            <span>{option.label}</span>
            <SelectItemIndicator>
              <Check size={12} aria-hidden="true" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
