'use client';

import { useEffect, useMemo } from 'react';
import type { Font } from '@/models/font.models';
import { isItalicFace } from '@/components/font/typePlaygroundState';
import { useAuth } from '@/lib/contexts/AuthContext';
import { loadAuthenticatedFontFace } from '@/lib/fonts/authenticatedFontLoader';

function metadataString(font: Font, key: string): string | undefined {
  const value = font.metadata?.[key];
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/** Load an authenticated FontFace for a variable font and return its CSS family name. */
export function useVariableFontFace(font: Font | null | undefined, fontFamilyName: string, enabled: boolean): string {
  const { user } = useAuth();
  const safeId = (font?.id ?? 'default').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeSubfamily = (font?.subfamily ?? 'Regular').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeFamily = fontFamilyName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const cssName = useMemo(
    () => `VFPlayground_${safeFamily}_${safeSubfamily}_${safeId}`,
    [safeFamily, safeSubfamily, safeId]
  );

  const cdn = font ? metadataString(font, 'cdnUrl') : undefined;
  const hasDynamicItalicAxis = Boolean(font?.variableAxes?.some((axis) => axis.tag === 'ital' || axis.tag === 'slnt'));
  const faceIsItalic = font ? isItalicFace(font) : false;

  useEffect(() => {
    if (!enabled || !user || !cdn) return;
    const styles: Array<'normal' | 'italic'> = hasDynamicItalicAxis
      ? ['normal', 'italic']
      : [faceIsItalic ? 'italic' : 'normal'];
    const getIdToken = (forceRefresh?: boolean) => user.getIdToken(forceRefresh);
    for (const style of styles) {
      void loadAuthenticatedFontFace({
        uid: user.uid,
        getIdToken,
        descriptor: { familyName: cssName, url: cdn, weight: '1 1000', style, display: 'swap' },
      });
    }
  }, [cdn, cssName, enabled, faceIsItalic, hasDynamicItalicAxis, user]);

  return cssName;
}
