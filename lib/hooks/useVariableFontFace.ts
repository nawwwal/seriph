'use client';

import { useEffect, useMemo } from 'react';
import type { Font } from '@/models/font.models';
import { isItalicFace } from '@/components/font/typePlaygroundState';
import { useOptionalAuth } from '@/lib/contexts/AuthContext';
import { loadAuthenticatedFontFaces } from '@/lib/fonts/authenticatedFontLoader';

function metadataString(font: Font, key: string): string | undefined {
  const value = font.metadata?.[key];
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/** Register a unique authenticated FontFace for a variable font and return its CSS family name. */
export function useVariableFontFace(font: Font | null | undefined, fontFamilyName: string, enabled: boolean): string {
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;
  const safeId = (font?.id ?? 'default').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeSubfamily = (font?.subfamily ?? 'Regular').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeFamily = fontFamilyName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const cssName = useMemo(
    () => `VFPlayground_${safeFamily}_${safeSubfamily}_${safeId}`,
    [safeFamily, safeSubfamily, safeId],
  );

  const cdn = font ? metadataString(font, 'cdnUrl') : undefined;
  const hasDynamicItalicAxis = Boolean(font?.variableAxes?.some((axis) => axis.tag === 'ital' || axis.tag === 'slnt'));
  const faceIsItalic = font ? isItalicFace(font) : false;

  useEffect(() => {
    if (!enabled || !user || !font || !cdn) return;
    const styles: Array<'normal' | 'italic'> = hasDynamicItalicAxis
      ? ['normal', 'italic']
      : [faceIsItalic ? 'italic' : 'normal'];
    void loadAuthenticatedFontFaces(
      user.uid,
      (forceRefresh) => user.getIdToken(forceRefresh),
      styles.map((style) => ({ family: cssName, url: cdn, weight: '1 1000', style })),
    );
  }, [cdn, cssName, enabled, font, hasDynamicItalicAxis, faceIsItalic, user]);

  return cssName;
}
