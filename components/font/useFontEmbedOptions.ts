import type { Font } from '@/models/font.models';
import { isItalicFont } from '@/lib/api/familyShare';

export type EmbedSnippetFormat = 'link' | 'import';

export interface EmbedStyleOption {
  key: string;
  weight: number;
  italic: boolean;
  label: string;
  font: Font;
}

export function normalizeEmbedWeight(weight: number | undefined): number {
  return typeof weight === 'number' && Number.isFinite(weight) && weight > 0 ? weight : 400;
}

export function getEmbedStyleKey(font: Font): string {
  return `${isItalicFont(font) ? 1 : 0}:${normalizeEmbedWeight(font.weight)}`;
}

function formatStyleLabel(font: Font, weight: number, italic: boolean): string {
  const subfamily = (font.subfamily || '').trim();
  if (subfamily) return `${weight} ${subfamily}`;
  return italic ? `${weight} Italic` : `${weight}`;
}

/** Deduplicate faces by (italic, weight) and sort upright-first, then ascending weight. */
export function buildEmbedStyleOptions(fonts: Font[]): EmbedStyleOption[] {
  const seen = new Map<string, EmbedStyleOption>();
  for (const font of fonts) {
    const italic = isItalicFont(font);
    const weight = normalizeEmbedWeight(font.weight);
    const key = `${italic ? 1 : 0}:${weight}`;
    if (!seen.has(key)) {
      seen.set(key, {
        key,
        weight,
        italic,
        label: formatStyleLabel(font, weight, italic),
        font,
      });
    }
  }
  return [...seen.values()].sort((a, b) => Number(a.italic) - Number(b.italic) || a.weight - b.weight);
}

/** Resolve active selected style keys, guaranteeing at least one key when options exist. */
export function resolveSelectedStyleKeys(
  options: EmbedStyleOption[],
  selectedKeys: string[] | null,
): string[] {
  const allKeys = options.map((option) => option.key);
  if (allKeys.length === 0) return [];
  if (selectedKeys === null) return allKeys;
  const valid = new Set(allKeys);
  const filtered = selectedKeys.filter((key) => valid.has(key));
  return filtered.length > 0 ? filtered : allKeys;
}

/** Toggle a style key while keeping at least one style selected. */
export function toggleEmbedStyleKey(
  currentKeys: string[],
  key: string,
  allKeys: string[],
): string[] {
  const active = new Set(currentKeys);
  if (active.has(key)) {
    if (active.size <= 1) return currentKeys;
    active.delete(key);
  } else if (allKeys.includes(key)) {
    active.add(key);
  }
  return allKeys.filter((candidate) => active.has(candidate));
}

/** Select Regular 400 upright, falling back to targetFace or closest upright face. */
export function getRegularOnlyKeys(
  options: EmbedStyleOption[],
  targetFace?: Font,
): string[] {
  if (options.length === 0) return [];
  const regular = options.find((option) => !option.italic && option.weight === 400);
  if (regular) return [regular.key];

  if (targetFace) {
    const targetKey = getEmbedStyleKey(targetFace);
    const targetOption = options.find((option) => option.key === targetKey);
    if (targetOption) return [targetOption.key];
  }

  const uprights = options.filter((option) => !option.italic);
  const pool = uprights.length > 0 ? uprights : options;
  let closest = pool[0]!;
  let minDistance = Math.abs(closest.weight - 400);
  for (const option of pool.slice(1)) {
    const distance = Math.abs(option.weight - 400);
    if (distance < minDistance) {
      closest = option;
      minDistance = distance;
    }
  }
  return [closest.key];
}
