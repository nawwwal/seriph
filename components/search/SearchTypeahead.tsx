'use client';

import {
  Autocomplete,
  AutocompleteClear,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteInput,
  AutocompleteList,
} from '@ui-sdk/react/autocomplete';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useMemo, useState, useSyncExternalStore } from 'react';
import { Search, X } from 'lucide-react';
import { useSearchIndex } from '@/lib/hooks/useSearchIndex';
import { rankLocalSearch } from '@/lib/search/localSearch';
import { searchHref } from '@/lib/search/searchFilterUrl';
import { notifySearchQueryChange } from '@/lib/search/searchRouteEvents';
import {
  readLocationSearchQ,
  SearchTypeaheadItem,
  subscribeUrlSearch,
} from './SearchTypeaheadItem';

function TypeaheadBase({
  variant,
  initialUrlSync,
}: {
  variant: 'header' | 'nav';
  initialUrlSync: boolean;
}) {
  const router = useRouter();
  const urlQ = useSyncExternalStore(subscribeUrlSearch, readLocationSearchQ, () => '');
  const [draft, setDraft] = useState<{ base: string; value: string } | null>(null);
  const query = initialUrlSync && draft?.base !== urlQ ? urlQ : (draft?.value ?? '');
  const [open, setOpen] = useState(false);
  const [barEl, setBarEl] = useState<HTMLDivElement | null>(null);
  const index = useSearchIndex({ enabled: open || Boolean(query.trim()) });
  const deferredQuery = useDeferredValue(query.trim());
  const suggestions = useMemo(
    () => (deferredQuery ? rankLocalSearch(index.items, deferredQuery, 6) : []),
    [index.items, deferredQuery],
  );

  const commitSearch = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    notifySearchQueryChange(trimmed);
    setOpen(false);
    router.push(searchHref(trimmed));
  };

  const isHeader = variant === 'header';

  return (
    <div
      ref={setBarEl}
      className={
        isHeader
          ? 'relative min-w-0 flex-1'
          : 'relative order-last basis-full sm:order-none sm:basis-auto sm:flex-1 sm:max-w-md sm:ml-1'
      }
    >
      <Autocomplete
        items={suggestions.map((item) => ({ value: item.name, label: item.name }))}
        filter={false}
        value={query}
        open={open && Boolean(query.trim())}
        onOpenChange={(nextOpen, details) => {
          if (nextOpen && details.reason !== 'input-change' && !query.trim()) {
            details.cancel();
            return;
          }
          setOpen(nextOpen);
        }}
        onValueChange={(nextValue) => {
          setDraft({ base: urlQ, value: nextValue });
          setOpen(Boolean(nextValue.trim()));
        }}
        onSubmit={(submittedValue, details) => {
          details.event?.preventDefault();
          commitSearch(submittedValue);
        }}
      >
        <div className={isHeader ? 'flex min-w-0 items-center gap-3' : 'relative flex items-center'}>
          {isHeader && <Search size={20} className="shrink-0 opacity-45" aria-hidden="true" />}
          <div
            className={isHeader ? 'grid min-w-0 flex-1 items-center' : 'relative w-full'}
            style={isHeader ? { fontFamily: 'var(--font-league-spartan), system-ui, sans-serif' } : undefined}
          >
            <AutocompleteInput
              type="search"
              aria-label="Search your type library"
              placeholder={isHeader ? undefined : 'Search by mood, intent, vibe…'}
              className={
                isHeader
                  ? 'header-search-input relative z-10 col-start-1 row-start-1 min-w-0 w-full border-0 bg-transparent text-xl font-bold uppercase not-italic leading-none tracking-tight text-[var(--ink)] outline-none sm:text-3xl md:text-4xl'
                  : 'h-8 w-full rule rounded-[var(--radius)] bg-[var(--paper)] px-3 pr-8 text-sm outline-none focus:border-[var(--ink)]'
              }
            />
            {isHeader && !query && (
              <span
                aria-hidden="true"
                className="pointer-events-none truncate col-start-1 row-start-1 text-xl font-bold uppercase not-italic tracking-tight text-[var(--ink)]/22 [text-box:trim-both_cap_alphabetic] sm:text-3xl md:text-4xl"
              >
                WHAT’S YOUR TYPE?
              </span>
            )}
          </div>
          <AutocompleteClear
            aria-label="Clear search"
            className="ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius)] opacity-60 hover:opacity-100 theme-focus-ring"
          >
            <X size={14} aria-hidden="true" />
          </AutocompleteClear>
        </div>
        <AutocompleteContent
          anchor={barEl}
          side="bottom"
          align="start"
          sideOffset={8}
          className="w-[var(--anchor-width)] max-w-[var(--anchor-width)] overflow-hidden"
        >
          <AutocompleteEmpty className="px-3 py-2.5 text-xs font-bold uppercase opacity-60">
            {index.error ? 'Search index unavailable' : index.isLoading ? 'Searching…' : 'No instant font matches'}
          </AutocompleteEmpty>
          <AutocompleteList className="max-h-72 overflow-y-auto divide-y divide-[var(--ink)]/10">
            {suggestions.map((item) => (
              <SearchTypeaheadItem key={item.id} item={item} onPicked={() => setOpen(false)} />
            ))}
          </AutocompleteList>
          <button
            type="button"
            onClick={() => commitSearch(query)}
            className="flex w-full items-center justify-between gap-3 rule-t px-3 py-2.5 text-left text-xs font-black uppercase hover:bg-[var(--ink)] hover:text-[var(--paper)] transition-colors"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Search size={13} className="shrink-0" aria-hidden="true" />
              <span className="truncate">Search “{query.trim()}”</span>
            </span>
            <span className="shrink-0 text-[10px] font-bold opacity-60">Enter</span>
          </button>
        </AutocompleteContent>
      </Autocomplete>
    </div>
  );
}

export function HeaderSearchTypeahead() {
  return <TypeaheadBase variant="header" initialUrlSync={false} />;
}

export function NavSearchTypeahead() {
  return <TypeaheadBase variant="nav" initialUrlSync />;
}
