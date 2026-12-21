'use client';

import ShelfSkeleton from '@/components/home/ShelfSkeleton';
import ShelfState from '@/components/home/ShelfState';
import WelcomeState from '@/components/home/WelcomeState';
import MergeSuggestionsBar from '@/components/home/MergeSuggestionsBar';
import { useCatalogPreview } from '@/lib/contexts/CatalogPreviewContext';
import type { FamilyMergeSuggestion } from '@/lib/api/mergeSuggestions';
import type { useInfiniteFamilies } from '@/lib/hooks/useInfiniteFamilies';
import type { useShelfMutations } from '@/lib/hooks/useShelfMutations';
import type { ShelfFamily } from '@/models/shelf.models';

type ShelfController = ReturnType<typeof useInfiniteFamilies>;
type ShelfMutations = ReturnType<typeof useShelfMutations>;

interface HomePageShelfContentProps {
  shelf: ShelfController;
  families: ShelfFamily[];
  flatGrid?: boolean;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  error?: string | null;
  onLoadMore?: () => void;
  mutations: ShelfMutations;
  mergeSuggestions: FamilyMergeSuggestion[];
  onDismissSuggestion?: (suggestionId: string) => void;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  isEmpty: boolean;
  showShelfSkeleton: boolean;
  onImport: () => void;
}

export default function HomePageShelfContent({
  shelf,
  families,
  flatGrid = false,
  hasMore = shelf.hasMore,
  isLoadingMore = shelf.isLoadingMore,
  error = shelf.error,
  onLoadMore = shelf.loadMore,
  mutations,
  mergeSuggestions,
  onDismissSuggestion,
  hasActiveFilters = false,
  onResetFilters,
  isEmpty,
  showShelfSkeleton,
  onImport,
}: HomePageShelfContentProps) {
  const { viewMode } = useCatalogPreview();
  if (showShelfSkeleton) return <ShelfSkeleton />;
  if (isEmpty) return <WelcomeState onImport={onImport} />;

  return (
    <>
      <MergeSuggestionsBar
        suggestions={mergeSuggestions}
        onReview={mutations.selectFamilies}
        onDismiss={onDismissSuggestion}
      />
      <ShelfState
        families={families}
        shelfMode={viewMode}
        flatGrid={flatGrid}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        isRefreshing={shelf.isRefreshing}
        error={error}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={onResetFilters}
        onLoadMore={onLoadMore}
        selectionState={mutations.selectionState}
        onEnterSelection={mutations.enterSelection}
        onToggleSelected={mutations.toggleSelection}
        onCancelSelection={mutations.cancelSelection}
        onDeleteFamilies={mutations.requestDelete}
      />
    </>
  );
}
