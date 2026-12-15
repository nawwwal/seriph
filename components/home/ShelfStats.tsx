'use client';

import type { ShelfStatsSummary } from '@/models/shelf.models';
import AppStatusStrip from '@/components/layout/AppStatusStrip';
import { TIMING } from '@/lib/motion/catalogDetailStoryboard';

interface ShelfStatsProps {
  stats: ShelfStatsSummary | null;
}

export default function ShelfStats({ stats }: ShelfStatsProps) {
  const familyCount = stats ? String(stats.familyCount) : '-';
  const styleCount = stats ? String(stats.styleCount) : '-';
  const recentFamily = stats?.recentFamilyName ?? '-';

  const items = [
    ['Families', familyCount],
    ['Styles', styleCount],
    ['Recent', recentFamily],
  ];
  return (
    <AppStatusStrip>
      <dl className="flex min-w-max items-center gap-x-2.5 sm:gap-x-4 whitespace-nowrap pr-2 text-[11px] sm:text-xs">
        {items.map(([label, value], i) => (
          <div
            key={label}
            className={`status-metric-enter items-baseline gap-1 shrink-0 whitespace-nowrap ${i === 2 ? 'hidden sm:flex' : 'flex'}`}
            style={{ animationDelay: `${i * TIMING.staggerMs}ms` }}
          >
            <dt className="font-bold opacity-60">{label}</dt>
            <dd className="max-w-44 truncate font-black tabular-nums" title={value}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </AppStatusStrip>
  );
}
