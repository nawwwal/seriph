export type ShelfSelectionState =
  | { mode: 'idle' }
  | { mode: 'selecting'; anchorFamilyId: string; selectedFamilyIds: string[] };

type SelectingShelfState = Extract<ShelfSelectionState, { mode: 'selecting' }>;

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

export function enterSelectionMode(familyId: string): SelectingShelfState {
  return enterSelectionModeWith([familyId]);
}

export function enterSelectionModeWith(familyIds: string[]): SelectingShelfState {
  const selectedFamilyIds = unique(familyIds.filter((id) => id.trim()));
  return { mode: 'selecting', anchorFamilyId: selectedFamilyIds[0] ?? '', selectedFamilyIds };
}

export function exitSelectionMode(): ShelfSelectionState {
  return { mode: 'idle' };
}

export function toggleSelectedFamily(state: ShelfSelectionState, familyId: string): ShelfSelectionState {
  if (state.mode === 'idle') return enterSelectionMode(familyId);
  const selected = state.selectedFamilyIds.includes(familyId)
    ? state.selectedFamilyIds.filter((id) => id !== familyId)
    : unique([...state.selectedFamilyIds, familyId]);
  if (selected.length === 0) return exitSelectionMode();
  return { ...state, selectedFamilyIds: selected };
}

export function selectionCanMerge(state: ShelfSelectionState): boolean {
  return state.mode === 'selecting' && state.selectedFamilyIds.length >= 2;
}
