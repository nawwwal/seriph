'use client';

import { createContext, use, useMemo, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ToggleChip } from '@/components/ui/ToggleChip';

export interface ActiveFilterPill {
  key: string;
  label: string;
  onRemove: () => void;
}

interface FilterContextValue {
  state: { activeCount: number };
  actions: { onReset?: () => void };
}

const FilterContext = createContext<FilterContextValue | undefined>(undefined);

function useRequiredFilterContext() {
  const ctx = use(FilterContext);
  if (!ctx) throw new Error('FilterBar compound children must render inside FilterBar.Root');
  return ctx;
}

function Root({
  activeCount = 0,
  onReset,
  children,
}: {
  activeCount?: number;
  onReset?: () => void;
  children: ReactNode;
}) {
  const value = useMemo<FilterContextValue>(
    () => ({ state: { activeCount }, actions: { onReset } }),
    [activeCount, onReset],
  );
  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>;
}

function Header() {
  const { state, actions } = useRequiredFilterContext();
  if (state.activeCount === 0 || !actions.onReset) return null;
  return (
    <div className="flex items-center justify-between gap-2 pb-2">
      <span className="rule rounded-[var(--radius)] px-1.5 py-0.5 text-[10px] font-black leading-none">
        {state.activeCount}
      </span>
      <Button
        onClick={actions.onReset}
        icon={<X size={14} aria-hidden="true" />}
        size="clearIcon"
        tone="plain"
        aria-label="Clear filters"
      />
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rule-t pt-3 first:border-t-0 first:pt-0">
      {children}
    </section>
  );
}

function Chip({
  label,
  count,
  pressed,
  onClick,
}: {
  label: string;
  count?: number;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <ToggleChip pressed={pressed} onPressedChange={() => onClick()} size="filterTiny">
      <span>{label}</span>
      {count !== undefined && <span className="ml-1 opacity-60">{count}</span>}
    </ToggleChip>
  );
}

export function ActiveFilterPills({
  pills,
  onReset,
}: {
  pills: ActiveFilterPill[];
  onReset?: () => void;
}) {
  if (pills.length === 0) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-1.5" aria-label="Active filters">
      {pills.map((pill) => (
        <Button
          key={pill.key}
          size="filterTiny"
          tone="active"
          aria-label={`Remove ${pill.label} filter`}
          onClick={pill.onRemove}
        >
          <span>{pill.label}</span>
          <X size={11} className="ml-1" aria-hidden="true" />
        </Button>
      ))}
      {onReset && pills.length > 1 && (
        <Button size="filterTiny" tone="plain" onClick={onReset}>
          Clear all
        </Button>
      )}
    </div>
  );
}

export const FilterBar = { Root, Header, Group, Chip, ActivePills: ActiveFilterPills };
