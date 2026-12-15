'use client';

import { Toggle as SdkToggle } from '@ui-sdk/react/toggle';
import { CatalogSortSelect } from '@/components/filters/CatalogSortSelect';
import { SHELF_SORT_OPTIONS, type CatalogSort } from '@/lib/search/catalogSort';
import {
  LETTER_INITIALS,
  toggleAlphabetInitial,
  type AlphabetInitial,
  type LetterInitial,
} from './alphabetFilter';
import type { ShelfFilterState } from './shelfFilters';
import ShelfFilterChips from './ShelfFilterChips';

interface AlphabetRailProps {
  selected: AlphabetInitial;
  presentInitials: ReadonlySet<LetterInitial>;
  onSelect: (initial: AlphabetInitial) => void;
  filters: ShelfFilterState;
  moods: readonly string[];
  onFiltersChange: (filters: ShelfFilterState) => void;
  sort: CatalogSort;
  onSortChange: (sort: CatalogSort) => void;
}

export default function AlphabetRail({
  selected,
  presentInitials,
  onSelect,
  filters,
  moods,
  onFiltersChange,
  sort,
  onSortChange,
}: AlphabetRailProps) {
  return (
    <nav
      aria-label="Filter families by initial"
      className="seriph-scrollbar h-full min-w-0 w-full max-w-full overflow-x-hidden overflow-y-auto md:h-auto md:overflow-visible"
    >
      <div className="min-w-0 w-full px-3 pb-3 pt-3 md:pt-0 sm:px-4 md:px-5 md:pb-4">
        <div className="mb-3">
          <CatalogSortSelect
            value={sort}
            options={SHELF_SORT_OPTIONS}
            onChange={onSortChange}
          />
        </div>
        <div className="grid w-full grid-cols-7 md:grid-cols-5 border-t border-l border-[var(--ink)]">
          {LETTER_INITIALS.map((initial) => {
            const isSelected = initial === selected;
            const isPresent = presentInitials.has(initial);
            return (
              <SdkToggle
                key={initial}
                pressed={isSelected}
                disabled={!isPresent}
                onPressedChange={() => onSelect(toggleAlphabetInitial(selected, initial))}
                className={`theme-focus-ring flex min-h-11 md:aspect-square items-center justify-center border-r border-b border-[var(--ink)] text-sm uppercase transition-colors sm:text-base ${
                  isSelected
                    ? 'ink-bg'
                    : isPresent
                      ? 'btn-ink'
                      : 'cursor-not-allowed'
                }`}
              >
                <span className={isPresent ? 'font-black' : 'font-normal opacity-35'}>
                  {initial}
                </span>
              </SdkToggle>
            );
          })}
        </div>
        <ShelfFilterChips filters={filters} moods={moods} onChange={onFiltersChange} />
      </div>
    </nav>
  );
}
