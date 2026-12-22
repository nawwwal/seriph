'use client';

import { useEffect, useId, useRef } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SegmentedControl, type SegmentedOption } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { TextInput } from '@/components/ui/TextInput';
import {
  PREVIEW_SIZE_MAX,
  PREVIEW_SIZE_MIN,
  shouldFocusPreviewOnKey,
  type CatalogViewMode,
} from '@/lib/catalog/catalogPreviewStorage';
import { useCatalogPreview } from '@/lib/contexts/CatalogPreviewContext';
import { cn } from '@/lib/utils/cn';

const VIEW_MODE_OPTIONS: readonly SegmentedOption<CatalogViewMode>[] = [
  { value: 'covers', label: 'Covers' },
  { value: 'list', label: 'List' },
];

interface CatalogPreviewBarProps {
  className?: string;
}

export default function CatalogPreviewBar({ className }: CatalogPreviewBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const sliderId = useId();
  const {
    previewText,
    previewSize,
    viewMode,
    setPreviewText,
    setPreviewSize,
    setViewMode,
    resetPreview,
    hasCustomPreview,
  } = useCatalogPreview();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !shouldFocusPreviewOnKey({
          key: event.key,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          defaultPrevented: event.defaultPrevented,
          target: event.target instanceof HTMLElement ? event.target : null,
        })
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <section
      aria-label="Catalog preview controls"
      className={cn(
        'rule rounded-[var(--radius)] bg-[var(--paper)] px-3 py-2.5 sm:px-4',
        className,
      )}
    >
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="flex min-w-[200px] flex-1 items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <TextInput
              ref={inputRef}
              value={previewText}
              onChange={(event) => setPreviewText(event.target.value)}
              placeholder="Type to preview… (P)"
              aria-label="Preview text"
              size="search"
              className="pr-9"
            />
            {previewText.length > 0 && (
              <Button
                type="button"
                size="clearIcon"
                tone="plain"
                aria-label="Clear preview text"
                onClick={() => {
                  setPreviewText('');
                  inputRef.current?.focus();
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 border-0 opacity-70 hover:opacity-100"
              >
                <X size={14} aria-hidden="true" />
              </Button>
            )}
          </div>
          {hasCustomPreview && (
            <Button
              type="button"
              size="sm"
              className="h-10 shrink-0 px-2.5"
              icon={<RotateCcw size={13} aria-hidden="true" />}
              onClick={resetPreview}
              aria-label="Reset preview text and size"
            >
              Reset
            </Button>
          )}
        </div>

        <div className="w-44 shrink-0 sm:w-52">
          <Slider
            id={sliderId}
            label="Size"
            min={PREVIEW_SIZE_MIN}
            max={PREVIEW_SIZE_MAX}
            step={1}
            unit="px"
            value={previewSize}
            onChange={setPreviewSize}
            ariaLabel="Specimen font size"
            ariaValueText={`${previewSize} pixels`}
          />
        </div>

        <div className="flex shrink-0 items-center pb-0.5">
          <SegmentedControl
            label="Catalog view mode"
            value={viewMode}
            options={VIEW_MODE_OPTIONS}
            onChange={setViewMode}
            size="sm"
          />
        </div>
      </div>
    </section>
  );
}
