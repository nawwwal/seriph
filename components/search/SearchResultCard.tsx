'use client';

import { memo, useMemo } from 'react';
import FamilyCover from '@/components/font/FamilyCover';
import type { CatalogViewMode } from '@/lib/catalog/catalogPreviewStorage';
import { useFamilyRoutePrefetch } from '@/lib/hooks/useFamilyRoutePrefetch';
import type { FamilyDetailPreviewInput } from '@/lib/cache/familyDetailPreview';
import type { SearchResultItem } from '@/models/search.models';
import type { ShelfFamily } from '@/models/shelf.models';

function SearchResultCard({ r, mode = 'covers' }: { r: SearchResultItem; mode?: CatalogViewMode }) {
  const familyId = r.slug || r.id;
  const preview = useMemo<FamilyDetailPreviewInput>(() => ({ kind: 'search', item: r }), [r]);
  useFamilyRoutePrefetch(familyId, true, preview);
  const family = useMemo<ShelfFamily>(() => ({
    id: familyId,
    name: r.name,
    normalizedName: r.normalizedName || familyId,
    classification: r.classification,
    styleCount: r.styleCount,
    isVariable: r.isVariable,
    updatedAt: r.updatedAt,
    coverFace: r.coverFace,
  }), [familyId, r.classification, r.coverFace, r.isVariable, r.name, r.normalizedName, r.styleCount, r.updatedAt]);

  const moods = (r.moods ?? []).slice(0, 3);
  const footer = r.summary || moods.length > 0 ? (
    <div className="rule-t bg-[var(--paper)] px-4 py-2.5 text-xs">
      {r.summary && <p className="line-clamp-2 opacity-75">{r.summary}</p>}
      {moods.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {moods.map((mood) => (
            <span key={mood} className="rule rounded-[var(--radius)] px-1.5 py-0.5 text-[9px] font-bold uppercase opacity-75">
              {mood}
            </span>
          ))}
        </div>
      )}
    </div>
  ) : undefined;

  return <FamilyCover family={family} mode={mode} footer={footer} />;
}

export default memo(SearchResultCard);
