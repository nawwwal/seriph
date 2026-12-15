'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { FontFamily } from '@/models/font.models';

interface FamilyHeaderProps {
  family: FontFamily;
}

function formatTag(raw: string): string {
  return raw.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

function uniqueTags(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const clean = formatTag(raw);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

export default function FamilyHeader({ family }: FamilyHeaderProps) {
  const meta = family.metadata;
  const pairingFamilies = meta?.enrichment?.pairingFamilies ?? [];
  const tags = uniqueTags([...(meta?.moods ?? []), ...(meta?.useCases ?? [])]);
  const peopleNames = (meta?.people ?? []).map((p) => p.name).filter(Boolean);

  return (
    <header className="w-full rule-b pb-4 sm:pb-5 md:pb-6">
      <h1 className="cap-tight [overflow-wrap:anywhere] uppercase font-black tracking-tight text-[clamp(40px,6vw,80px)] leading-[0.9]">
        {family.name}
      </h1>
      {family.description && (
        <p className="mt-3 sm:mt-4 max-w-3xl text-base sm:text-lg tracking-tight">
          {family.description}
        </p>
      )}
      {tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="rounded-[var(--radius)] bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink)]/75"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
      {pairingFamilies.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {pairingFamilies.map((pair) => (
            <Link
              key={pair.id}
              href={`/family/${pair.slug}`}
              className="inline-flex items-center gap-1 rule rounded-[var(--radius)] px-2.5 py-1 text-xs font-bold uppercase btn-ink transition-colors whitespace-nowrap"
            >
              <span>{pair.name}</span>
              <ArrowUpRight size={12} className="shrink-0 opacity-70" aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
      {peopleNames.length > 0 && (
        <div className="mt-3 text-sm opacity-75">
          {peopleNames.join(' · ')}
        </div>
      )}
    </header>
  );
}
