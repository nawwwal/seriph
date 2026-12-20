'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  advanceShelfSliceCount,
  CLIENT_SHELF_PAGE_SIZE,
  computeShelfSliceState,
} from './shelfSlicePagination';

interface UseShelfSlicePaginationOptions<T> {
  items: T[];
  enabled: boolean;
  resetKey: string;
  pageSize?: number;
}

export function useShelfSlicePagination<T>({
  items,
  enabled,
  resetKey,
  pageSize = CLIENT_SHELF_PAGE_SIZE,
}: UseShelfSlicePaginationOptions<T>) {
  const [pagination, setPagination] = useState(() => ({
    resetKey,
    visibleCount: pageSize,
  }));

  if (pagination.resetKey !== resetKey) {
    setPagination({ resetKey, visibleCount: pageSize });
  }

  const visibleCount = pagination.resetKey === resetKey ? pagination.visibleCount : pageSize;
  const totalCount = items.length;

  const { pagedItems, hasMoreClient } = useMemo(
    () => computeShelfSliceState(items, enabled, visibleCount, pageSize),
    [enabled, items, pageSize, visibleCount],
  );

  const loadMoreClient = useCallback(() => {
    if (!enabled) return;
    setPagination((prev) => {
      const current = prev.resetKey === resetKey ? prev.visibleCount : pageSize;
      const next = advanceShelfSliceCount(current, totalCount, pageSize);
      if (next === current && prev.resetKey === resetKey) return prev;
      return { resetKey, visibleCount: next };
    });
  }, [enabled, pageSize, resetKey, totalCount]);

  return {
    pagedItems,
    hasMoreClient,
    loadMoreClient,
    visibleCount,
  };
}
