'use client';

import { useEffect } from 'react';
import { FontFamily } from '@/models/font.models';
import type { ShelfFamily } from '@/models/shelf.models';
import { useOptionalAuth } from '@/lib/contexts/AuthContext';
import { loadAuthenticatedFontFace } from '@/lib/fonts/authenticatedFontLoader';

export function getSampleChars(_classification?: string): string {
  return 'ABC';
}

export function isFullFamily(family: FontFamily | ShelfFamily): family is FontFamily {
  return 'fonts' in family;
}

export function toShelfFamily(family: FontFamily | ShelfFamily): ShelfFamily {
  if (!isFullFamily(family)) return family;
  return {
    id: family.id,
    name: family.name,
    normalizedName: family.normalizedName,
    classification: family.classification,
    styleCount: family.fonts.length,
    isVariable: family.fonts.some((font) => font.isVariable),
    updatedAt: family.lastModified,
  };
}

export function useRegisterShelfFace(family: FontFamily | ShelfFamily, enabled: boolean): void {
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;
  const coverFace = isFullFamily(family) ? null : family.coverFace;
  const cdnUrl = coverFace?.cdnUrl;
  const weight = coverFace?.weight ?? 400;
  const italic = Boolean(coverFace?.italic);
  const familyName = family.name;

  useEffect(() => {
    if (!enabled || !user || !cdnUrl) return;
    void loadAuthenticatedFontFace({
      ownerUid: user.uid,
      getIdToken: (forceRefresh) => user.getIdToken(forceRefresh),
      descriptor: {
        family: familyName,
        url: cdnUrl,
        weight: String(weight),
        style: italic ? 'italic' : 'normal',
      },
    });
  }, [enabled, user, familyName, cdnUrl, weight, italic]);
}

/** Cover art slot — left empty for handcrafted patterns later. */
export function GeneratedCoverArt(_props: { family: FontFamily | ShelfFamily; coverSeed: number }) {
  return null;
}
