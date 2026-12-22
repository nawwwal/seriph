'use client';

import { Button } from '@/components/ui/Button';
import { SegmentedControl, type SegmentedOption } from '@/components/ui/SegmentedControl';
import type { CssDisplayStrategy } from '@/lib/api/familyShare';
import type { EmbedSnippetFormat, EmbedStyleOption } from './useFontEmbedOptions';

const DISPLAY_OPTIONS: readonly SegmentedOption<CssDisplayStrategy>[] = [
  { value: 'swap', label: 'swap' },
  { value: 'optional', label: 'optional' },
  { value: 'fallback', label: 'fallback' },
];

const FORMAT_OPTIONS: readonly SegmentedOption<EmbedSnippetFormat>[] = [
  { value: 'link', label: '<link>' },
  { value: 'import', label: '@import' },
];

interface UseFontEmbedControlsProps {
  styleOptions: EmbedStyleOption[];
  selectedKeys: string[];
  display: CssDisplayStrategy;
  format: EmbedSnippetFormat;
  onToggleStyle: (key: string) => void;
  onSelectAll: () => void;
  onSelectRegularOnly: () => void;
  onDisplayChange: (display: CssDisplayStrategy) => void;
  onFormatChange: (format: EmbedSnippetFormat) => void;
}

export default function UseFontEmbedControls({
  styleOptions,
  selectedKeys,
  display,
  format,
  onToggleStyle,
  onSelectAll,
  onSelectRegularOnly,
  onDisplayChange,
  onFormatChange,
}: UseFontEmbedControlsProps) {
  const selectedSet = new Set(selectedKeys);
  const showStyleSelector = styleOptions.length > 1;

  return (
    <div className="space-y-2.5 pt-1">
      {showStyleSelector && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs uppercase font-bold opacity-60">
              Styles ({selectedSet.size}/{styleOptions.length})
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                disabled={selectedSet.size === styleOptions.length}
                onClick={onSelectAll}
              >
                Select all
              </Button>
              <Button type="button" size="sm" onClick={onSelectRegularOnly}>
                Regular only
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Embed font styles">
            {styleOptions.map((option) => {
              const checked = selectedSet.has(option.key);
              const isLastSelected = checked && selectedSet.size === 1;
              return (
                <label
                  key={option.key}
                  className={`inline-flex items-center gap-1.5 rule rounded-[var(--radius)] px-2 py-1 text-xs font-bold select-none transition-colors ${
                    checked ? 'bg-[var(--ink)] text-[var(--paper)]' : 'opacity-75 hover:opacity-100'
                  } ${isLastSelected ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isLastSelected}
                    onChange={() => onToggleStyle(option.key)}
                    className="h-3.5 w-3.5 accent-current cursor-inherit"
                  />
                  <span>{option.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase font-bold opacity-60">Display</span>
          <SegmentedControl
            label="Font display strategy"
            size="xs"
            value={display}
            options={DISPLAY_OPTIONS}
            onChange={onDisplayChange}
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase font-bold opacity-60">Format</span>
          <SegmentedControl
            label="CSS embed format"
            size="xs"
            value={format}
            options={FORMAT_OPTIONS}
            onChange={onFormatChange}
          />
        </div>
      </div>
    </div>
  );
}
