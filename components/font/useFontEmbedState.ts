'use client';

import { useMemo, useState } from 'react';
import type { Font } from '@/models/font.models';
import type { CssDisplayStrategy } from '@/lib/api/familyShare';
import {
  buildEmbedStyleOptions,
  getRegularOnlyKeys,
  resolveSelectedStyleKeys,
  toggleEmbedStyleKey,
  type EmbedSnippetFormat,
} from './useFontEmbedOptions';

interface EmbedPrefs {
  familyId: string;
  selectedKeys: string[] | null;
  display: CssDisplayStrategy;
  format: EmbedSnippetFormat;
}

const DEFAULT_DISPLAY: CssDisplayStrategy = 'swap';
const DEFAULT_FORMAT: EmbedSnippetFormat = 'link';

export function useFontEmbedState(familyId: string, fonts: Font[], targetFace?: Font) {
  const [embedPrefs, setEmbedPrefs] = useState<EmbedPrefs | null>(null);
  const activePrefs = embedPrefs?.familyId === familyId ? embedPrefs : null;
  const display = activePrefs?.display ?? DEFAULT_DISPLAY;
  const format = activePrefs?.format ?? DEFAULT_FORMAT;

  const styleOptions = useMemo(() => buildEmbedStyleOptions(fonts), [fonts]);
  const allStyleKeys = useMemo(() => styleOptions.map((option) => option.key), [styleOptions]);
  const selectedKeys = useMemo(
    () => resolveSelectedStyleKeys(styleOptions, activePrefs?.selectedKeys ?? null),
    [activePrefs?.selectedKeys, styleOptions],
  );
  const selectedFonts = useMemo(() => {
    const selectedSet = new Set(selectedKeys);
    return styleOptions.filter((option) => selectedSet.has(option.key)).map((option) => option.font);
  }, [selectedKeys, styleOptions]);

  const updatePrefs = (patch: Partial<Omit<EmbedPrefs, 'familyId'>>) => {
    setEmbedPrefs((prev) => {
      const base = prev?.familyId === familyId
        ? prev
        : { familyId, selectedKeys: null, display: DEFAULT_DISPLAY, format: DEFAULT_FORMAT };
      return { ...base, ...patch };
    });
  };

  return {
    styleOptions,
    selectedKeys,
    selectedFonts,
    display,
    format,
    onToggleStyle: (key: string) => updatePrefs({ selectedKeys: toggleEmbedStyleKey(selectedKeys, key, allStyleKeys) }),
    onSelectAll: () => updatePrefs({ selectedKeys: null }),
    onSelectRegularOnly: () => updatePrefs({ selectedKeys: getRegularOnlyKeys(styleOptions, targetFace) }),
    onDisplayChange: (nextDisplay: CssDisplayStrategy) => updatePrefs({ display: nextDisplay }),
    onFormatChange: (nextFormat: EmbedSnippetFormat) => updatePrefs({ format: nextFormat }),
  };
}
