'use client';

import { useEffect, useMemo } from 'react';
import type { FontFamily } from '@/models/font.models';
import { useOptionalAuth } from '@/lib/contexts/AuthContext';
import { loadAuthenticatedFontFaces } from '@/lib/fonts/authenticatedFontLoader';
import { buildFamilyFontFaceDescriptors } from '@/lib/hooks/fontFaceRules';

export function useRegisterFamilyFonts(
  family: FontFamily | null | undefined,
  options?: { enabled?: boolean; representativeOnly?: boolean },
) {
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;
  const enabled = options?.enabled ?? true;
  const representativeOnly = options?.representativeOnly ?? false;
  const descriptors = useMemo(() => {
    if (!family || !family.fonts || family.fonts.length === 0) return [];
    return buildFamilyFontFaceDescriptors(family, representativeOnly);
  }, [family, representativeOnly]);

  useEffect(() => {
    if (!enabled || !user || descriptors.length === 0) return;
    void loadAuthenticatedFontFaces(
      user.uid,
      (forceRefresh) => user.getIdToken(forceRefresh),
      descriptors,
    );
  }, [enabled, user, descriptors]);
}
