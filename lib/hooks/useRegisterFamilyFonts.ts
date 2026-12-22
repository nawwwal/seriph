'use client';

import { useEffect, useMemo } from 'react';
import type { FontFamily } from '@/models/font.models';
import { useAuth } from '@/lib/contexts/AuthContext';
import { loadAuthenticatedFontFace } from '@/lib/fonts/authenticatedFontLoader';
import { buildFamilyFontFaceDescriptors } from '@/lib/hooks/fontFaceRules';

export function useRegisterFamilyFonts(
  family: FontFamily | null | undefined,
  options?: { enabled?: boolean; representativeOnly?: boolean }
) {
  const { user } = useAuth();
  const enabled = options?.enabled ?? true;
  const representativeOnly = options?.representativeOnly ?? false;
  const descriptors = useMemo(() => {
    if (!family || !family.fonts || family.fonts.length === 0) return [];
    return buildFamilyFontFaceDescriptors(family, representativeOnly);
  }, [family, representativeOnly]);

  useEffect(() => {
    if (!enabled || !user || descriptors.length === 0) return;
    const controller = new AbortController();
    const getIdToken = (forceRefresh?: boolean) => user.getIdToken(forceRefresh);
    for (const descriptor of descriptors) {
      void loadAuthenticatedFontFace({
        uid: user.uid,
        getIdToken,
        descriptor,
        signal: controller.signal,
      });
    }
    return () => controller.abort();
  }, [descriptors, enabled, user]);
}
