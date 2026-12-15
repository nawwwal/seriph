'use client';

import { useCallback, useMemo, useRef } from 'react';
import AlphabetRail from '@/components/home/AlphabetRail';
import HomeCatalogCanvas from '@/components/home/HomeCatalogCanvas';
import HomeShell from '@/components/home/HomeShell';
import ShelfStats from '@/components/home/ShelfStats';
import DeleteFamiliesDialog from '@/components/home/DeleteFamiliesDialog';
import { useShelfScrollRestoration } from '@/lib/hooks/useShelfScrollRestoration';
import { useHomeShelfView } from './useHomeShelfView';
import { useSeriphWebMcp } from '@/lib/hooks/useSeriphWebMcp';
import type { User } from 'firebase/auth';

export default function HomePageContent({ user }: { user: User }) {
  const getIdToken = useCallback(() => user.getIdToken(), [user]);
  useSeriphWebMcp(getIdToken);
  const view = useHomeShelfView(user);
  const shelfScrollRef = useRef<HTMLDivElement>(null);
  const saveShelfScroll = useShelfScrollRestoration({
    uid: user.uid,
    scrollRef: shelfScrollRef,
    familyCount: view.shelf.families.length,
    hasMore: view.shelf.hasMore,
    isLoadingMore: view.shelf.isLoadingMore,
    loadMore: view.shelf.loadMore,
  });

  const pendingDeleteNames = useMemo(() => {
    const ids = view.mutations.pendingDeleteIds;
    if (!ids?.length) return undefined;
    const byId = new Map<string, string>();
    for (const family of view.shelf.families) byId.set(family.id, family.name);
    for (const family of view.visibleFamilies) byId.set(family.id, family.name);
    return ids.map((id) => byId.get(id)).filter((name): name is string => Boolean(name));
  }, [view.mutations.pendingDeleteIds, view.shelf.families, view.visibleFamilies]);

  return (
    <>
      <HomeShell
        alphabetRail={(
          <AlphabetRail
            selected={view.activeInitial}
            presentInitials={view.presentInitials}
            onSelect={view.setSelectedInitial}
            filters={view.filters}
            moods={view.moods}
            onFiltersChange={view.setFilters}
            sort={view.sort}
            onSortChange={view.setSort}
          />
        )}
        statusStrip={<ShelfStats stats={view.shelf.stats} />}
        catalogCanvas={(
          <HomeCatalogCanvas
            view={view}
            scrollRef={shelfScrollRef}
            onScrollInteraction={saveShelfScroll}
          />
        )}
      />
      {view.mutations.pendingDeleteIds && (
        <DeleteFamiliesDialog
          count={view.mutations.pendingDeleteIds.length}
          familyNames={pendingDeleteNames}
          isDeleting={view.mutations.isMutating}
          error={view.mutations.deleteError}
          onCancel={() => !view.mutations.isMutating && view.mutations.setPendingDeleteIds(null)}
          onConfirm={view.mutations.confirmDelete}
        />
      )}
    </>
  );
}
