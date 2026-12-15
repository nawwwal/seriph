'use client';

import { useCallback, useState } from 'react';
import type { User } from 'firebase/auth';
import { hardDeleteFamilies, mergeFamilies, undoFamilyMerge } from '@/lib/api/familyMutations';
import {
  enterSelectionMode,
  enterSelectionModeWith,
  exitSelectionMode,
  selectionCanMerge,
  toggleSelectedFamily,
  type ShelfSelectionState,
} from '@/lib/shelf/selectionState';
import { toast } from '@/lib/ui/toast';

interface UseShelfMutationsInput {
  user: User | null;
  refreshShelf: () => Promise<void>;
}

export function useShelfMutations({ user, refreshShelf }: UseShelfMutationsInput) {
  const [selectionState, setSelectionState] = useState<ShelfSelectionState>({ mode: 'idle' });
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const selectedFamilyIds = selectionState.mode === 'selecting' ? selectionState.selectedFamilyIds : [];

  const enterSelection = useCallback((familyId: string) => {
    setMutationError(null);
    setSelectionState(enterSelectionMode(familyId));
  }, []);

  const selectFamilies = useCallback((familyIds: string[]) => {
    setMutationError(null);
    setSelectionState(enterSelectionModeWith(familyIds));
  }, []);

  const toggleSelection = useCallback((familyId: string) => {
    setSelectionState((current) => toggleSelectedFamily(current, familyId));
  }, []);

  const cancelSelection = useCallback(() => {
    setMutationError(null);
    setSelectionState(exitSelectionMode());
  }, []);

  const undoMergeById = useCallback(async (mergeId: string) => {
    if (!user) return;
    setIsMutating(true);
    setMutationError(null);
    try {
      await undoFamilyMerge({ getIdToken: () => user.getIdToken(), mergeId });
      toast.success('Merge undone');
      await refreshShelf();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to undo merge.';
      setMutationError(message);
      toast.error(message);
    } finally {
      setIsMutating(false);
    }
  }, [refreshShelf, user]);

  const mergeSelected = useCallback(async () => {
    if (!user || selectionState.mode !== 'selecting' || !selectionCanMerge(selectionState)) return;
    const targetFamilyId = selectionState.selectedFamilyIds.includes(selectionState.anchorFamilyId)
      ? selectionState.anchorFamilyId
      : selectionState.selectedFamilyIds[0]!;
    setIsMutating(true);
    setMutationError(null);
    try {
      const result = await mergeFamilies({ getIdToken: () => user.getIdToken(), familyIds: selectionState.selectedFamilyIds, targetFamilyId });
      setSelectionState(exitSelectionMode());
      toast('Merged families', {
        description: 'You can undo this merge briefly.',
        action: { label: 'Undo', onAction: () => { void undoMergeById(result.mergeId); } },
      });
      await refreshShelf();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to merge families.';
      setMutationError(message);
      toast.error(message);
    } finally {
      setIsMutating(false);
    }
  }, [refreshShelf, selectionState, undoMergeById, user]);

  const requestDelete = useCallback((familyIds: string[]) => {
    setDeleteError(null);
    setPendingDeleteIds(familyIds);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!user || !pendingDeleteIds?.length) return;
    const deletedCount = pendingDeleteIds.length;
    setIsMutating(true);
    setDeleteError(null);
    try {
      await hardDeleteFamilies({ getIdToken: () => user.getIdToken(), familyIds: pendingDeleteIds });
      setPendingDeleteIds(null);
      setSelectionState(exitSelectionMode());
      toast.success(deletedCount === 1 ? 'Deleted family' : `Deleted ${deletedCount} families`);
      await refreshShelf();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Failed to delete families.');
    } finally {
      setIsMutating(false);
    }
  }, [pendingDeleteIds, refreshShelf, user]);

  return { selectionState, selectedFamilyIds, pendingDeleteIds, mutationError, deleteError, isMutating, selectionCanMerge, enterSelection, selectFamilies, toggleSelection, cancelSelection, mergeSelected, requestDelete, confirmDelete, setPendingDeleteIds };
}
