'use client';

import { useMemo, useState } from 'react';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { FontFamily, Font as FontVariant } from '@/models/font.models';
import StyleCard from './StyleCard';
import { isItalicFace } from './typePlaygroundState';

const FILTERS = ['All', 'Regular', 'Bold', 'Italic'] as const;
type StyleFilter = typeof FILTERS[number];

function matchesStyleFilter(filter: StyleFilter, subfamilyName: string, variants: FontVariant[]): boolean {
  if (filter === 'All') return true;
  if (filter === 'Italic') return variants.some((v) => isItalicFace(v)) || /italic|oblique/i.test(subfamilyName);
  if (filter === 'Bold') return variants.some((v) => (v.weight || 400) >= 600) || /bold|black|heavy|semibold|demibold/i.test(subfamilyName);
  if (filter === 'Regular') return variants.some((v) => (v.weight || 400) === 400 && !isItalicFace(v)) || /regular|book|normal|roman/i.test(subfamilyName);
  return true;
}

export default function FamilyStyles({ family }: { family: FontFamily }) {
  const [activeFilter, setActiveFilter] = useState<StyleFilter>('All');

  const grouped = useMemo(
    () => Object.groupBy(family.fonts ?? [], (font) => font.subfamily || 'Unknown Subfamily'),
    [family]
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

  return (
    <section className="mt-6">
      <div className="flex flex-wrap gap-3 justify-between items-center rule-b pb-4">
        <h2 className="uppercase font-black text-2xl sm:text-3xl">Styles</h2>
        <SegmentedControl
          label="Filter styles"
          value={activeFilter}
          options={FILTERS.map((filter) => ({ value: filter, label: filter }))}
          onChange={setActiveFilter}
        />
      </div>
      {entries.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {entries.map(([subfamilyName, variants]) => (
            <StyleCard key={subfamilyName} subfamilyName={subfamilyName} variants={variants} familyName={family.name} />
          ))}
        </div>
      ) : (
        <p className="mt-6 text-sm opacity-70">No styles match {activeFilter}.</p>
      )}
    </section>
  );
}
