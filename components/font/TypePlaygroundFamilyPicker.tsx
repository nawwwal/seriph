'use client';

import { useMemo } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import type { SearchIndexItem } from '@/models/search.models';
import type { PairingTarget } from './typePlaygroundModel';

interface TypePlaygroundFamilyPickerProps {
  currentFamilyId: string;
  suggested: PairingTarget[];
  libraryItems: SearchIndexItem[];
  value: PairingTarget | null;
  isLoadingLibrary: boolean;
  onChange: (target: PairingTarget) => void;
}

export default function TypePlaygroundFamilyPicker({
  currentFamilyId,
  suggested,
  libraryItems,
  value,
  isLoadingLibrary,
  onChange,
}: TypePlaygroundFamilyPickerProps) {
  const options = useMemo(() => {
    const map = new Map<string, PairingTarget & { label: string }>();
    for (const pair of suggested) {
      map.set(pair.id, { ...pair, label: `${pair.name} · Suggested` });
    }
    const sorted = [...libraryItems].sort((a, b) => a.name.localeCompare(b.name));
    for (const item of sorted) {
      if (item.id === currentFamilyId || map.has(item.id)) continue;
      map.set(item.id, { id: item.id, slug: item.slug, name: item.name, label: item.name });
    }
    if (value && !map.has(value.id)) {
      map.set(value.id, { ...value, label: value.name });
    }
    return Array.from(map.values());
  }, [currentFamilyId, libraryItems, suggested, value]);

  const items = useMemo(
    () => options.map((opt) => ({ value: opt.id, label: opt.label })),
    [options],
  );

  const selectedValue = value?.id ?? '';

  return (
    <Select
      items={items}
      value={selectedValue}
      onValueChange={(next) => {
        if (typeof next !== 'string' || !next) return;
        const found = options.find((opt) => opt.id === next);
        if (found) onChange({ id: found.id, slug: found.slug, name: found.name });
      }}
    >
      <SelectTrigger
        aria-label="Pair with family"
        className="flex min-w-0 w-full items-center gap-2 rounded-[var(--radius)] rule bg-[var(--paper)] px-3 py-2 text-left outline-none theme-focus-ring"
      >
        <SelectValue
          placeholder={isLoadingLibrary ? 'Loading library…' : 'Choose a family to pair…'}
          className="min-w-0 flex-1 truncate text-sm font-extrabold uppercase tracking-tight"
        />
        <ChevronDown size={16} className="shrink-0 opacity-60" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent
        side="bottom"
        align="start"
        sideOffset={6}
        className="max-h-[min(20rem,50vh)] min-w-[var(--anchor-width)] max-w-[min(28rem,calc(100vw-2rem))] overflow-y-auto p-1"
      >
        {options.length === 0 ? (
          <div className="px-3 py-2 text-xs font-medium opacity-60">
            {isLoadingLibrary ? 'Loading library…' : 'No other families in your library yet.'}
          </div>
        ) : (
          options.map((option) => (
            <SelectItem
              key={option.id}
              value={option.id}
              label={option.label}
              className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-sharp)] px-3 py-2 text-sm font-bold uppercase tracking-tight outline-none data-[highlighted]:bg-[var(--ink)] data-[highlighted]:text-[var(--paper)] data-[selected]:font-extrabold"
            >
              <span className="min-w-0 truncate">{option.label}</span>
            </SelectItem>
          ))
        )}
      </SelectContent>
    </Select>
  );
}
