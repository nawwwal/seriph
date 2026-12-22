'use client';

import { useMemo, useState } from 'react';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { FontFamily, Font as FontVariant } from '@/models/font.models';
import { useOptionalFamilyDetail } from './FamilyDetailContext';
import StyleCard from './StyleCard';
import { isItalicFace } from './typePlaygroundState';

const FILTERS = ['All', 'Regular', 'Bold', 'Italic'] as const;
type StyleFilter = typeof FILTERS[number];

const PREVIEW_MODES = [
  { value: 'specimen', label: 'Specimen' },
  { value: 'phrase', label: 'Phrase' },
] as const;
type CardPreviewMode = typeof PREVIEW_MODES[number]['value'];

function matchesStyleFilter(filter: StyleFilter, subfamilyName: string, variants: FontVariant[]): boolean {
  if (filter === 'All') return true;
  if (filter === 'Italic') return variants.some((v) => isItalicFace(v)) || /italic|oblique/i.test(subfamilyName);
  if (filter === 'Bold') return variants.some((v) => (v.weight || 400) >= 600) || /bold|black|heavy|semibold|demibold/i.test(subfamilyName);
  if (filter === 'Regular') return variants.some((v) => (v.weight || 400) === 400 && !isItalicFace(v)) || /regular|book|normal|roman/i.test(subfamilyName);
  return true;
}

export default function FamilyStyles({ family }: { family: FontFamily }) {
  const ctx = useOptionalFamilyDetail();
  const [activeFilter, setActiveFilter] = useState<StyleFilter>('All');
  const [previewMode, setPreviewMode] = useState<CardPreviewMode>('specimen');
  const [customPhrase, setCustomPhrase] = useState<string | null>(null);

  const grouped = useMemo(
    () => Object.groupBy(family.fonts ?? [], (font) => font.subfamily || 'Unknown Subfamily'),
    [family],
  );

  const filtered = useMemo(() => {
    const groups = grouped as Record<string, FontVariant[]>;
    if (activeFilter === 'All') return groups;
    return Object.entries(groups).reduce((acc, [key, variants]) => {
      if (variants && matchesStyleFilter(activeFilter, key, variants)) acc[key] = variants;
      return acc;
    }, {} as Record<string, FontVariant[]>);
  }, [grouped, activeFilter]);

  const entries = Object.entries(filtered);
  const phraseValue = customPhrase ?? ctx?.state.playgroundText ?? `The quick brown fox jumps over the lazy dog.`;
  const activePreviewText = previewMode === 'phrase' ? phraseValue : undefined;

  return (
    <section className="mt-6">
      <div className="flex flex-wrap gap-3 justify-between items-center rule-b pb-4">
        <h2 className="uppercase font-black text-2xl sm:text-3xl">Styles</h2>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            label="Style card preview"
            value={previewMode}
            options={PREVIEW_MODES}
            onChange={setPreviewMode}
            size="xs"
          />
          <SegmentedControl
            label="Filter styles"
            value={activeFilter}
            options={FILTERS.map((filter) => ({ value: filter, label: filter }))}
            onChange={setActiveFilter}
          />
        </div>
      </div>
      {previewMode === 'phrase' && (
        <div className="mt-4">
          <label htmlFor="styles-preview-phrase" className="sr-only">
            Style cards preview text
          </label>
          <input
            id="styles-preview-phrase"
            type="text"
            value={phraseValue}
            onChange={(event) => setCustomPhrase(event.target.value)}
            placeholder="Type preview text for style cards…"
            className="w-full rounded-[var(--radius)] rule bg-[var(--paper)] px-3 py-2 text-sm font-medium outline-none theme-focus-ring"
          />
        </div>
      )}
      {entries.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {entries.map(([subfamilyName, variants]) => (
            <StyleCard
              key={subfamilyName}
              subfamilyName={subfamilyName}
              variants={variants}
              familyName={family.name}
              previewText={activePreviewText}
            />
          ))}
        </div>
      ) : (
        <p className="mt-6 text-sm opacity-70">No styles match {activeFilter}.</p>
      )}
    </section>
  );
}
