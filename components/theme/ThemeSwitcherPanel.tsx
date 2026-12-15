'use client';

import { Listbox, ListboxItem, ListboxItemIndicator } from '@ui-sdk/react/listbox';
import { Check } from 'lucide-react';
import { PopoverContent } from '@/components/ui/Popover';
import { themeMetaList } from '@/lib/theme/themeMeta';
import type { ThemeName } from '@/lib/theme/themes';
import ThemeSwatch from './ThemeSwatch';

interface ThemeSwitcherPanelProps {
  committedValue: ThemeName;
  side?: 'top' | 'bottom';
  onPreview: (theme: ThemeName) => void;
  onCommit: (theme: ThemeName) => void;
}

export default function ThemeSwitcherPanel({
  committedValue,
  side = 'top',
  onPreview,
  onCommit,
}: ThemeSwitcherPanelProps) {
  return (
    <PopoverContent
      side={side}
      align="end"
      sideOffset={10}
      className="w-56 overflow-hidden p-1.5"
    >
      <Listbox
        aria-label="Theme"
        activation="manual"
        virtualFocus
        value={committedValue}
        onHighlight={(next) => {
          if (next) onPreview(next as ThemeName);
        }}
        onValueChange={(next) => {
          if (next) onCommit(next as ThemeName);
        }}
        className="seriph-scrollbar max-h-72 overflow-y-auto space-y-0.5 outline-none"
      >
        {themeMetaList.map((item) => (
          <ListboxItem
            key={item.value}
            value={item.value}
            label={item.label}
            className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius)] px-2.5 py-2 text-xs font-extrabold uppercase tracking-wide outline-none data-[highlighted]:bg-[var(--ink)] data-[highlighted]:text-[var(--paper)]"
          >
            <ThemeSwatch theme={item.value} size="chip" />
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            <ListboxItemIndicator>
              <Check size={13} aria-hidden="true" />
            </ListboxItemIndicator>
          </ListboxItem>
        ))}
      </Listbox>
    </PopoverContent>
  );
}
