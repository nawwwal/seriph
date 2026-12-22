import type { Font, FontFamilyShare } from '@/models/font.models';

export type ShareAction = 'enable' | 'disable' | 'rotate';
export type CssDisplayStrategy = 'swap' | 'optional' | 'fallback';

export interface PublicShareUrls {
  cssHref: string;
  linkSnippet: string;
  importSnippet: string;
  woff2Url: string;
}

interface ApiEnvelope<T> {
  data?: T;
  error?: { message?: string };
}

export function isItalicFont(font: Font): boolean {
  const metadata = font.metadata;
  const canonicalStyle = metadata
    ? [metadata.styleName, metadata.fontStyle].filter((value): value is string => typeof value === 'string').join(' ')
    : '';
  return (
    Boolean(font.italic) ||
    metadata?.italic === true ||
    metadata?.isItalic === true ||
    /italic|oblique/i.test(`${font.subfamily || ''} ${font.style || ''} ${canonicalStyle}`)
  );
}

export function buildCss2Spec(fonts: Font[]): string {
  if (fonts.length === 0) return '';
  if (fonts.some(isItalicFont)) {
    const tuples = [...new Set(fonts.map((font) => `${isItalicFont(font) ? 1 : 0},${font.weight || 400}`))]
      .sort((a, b) => {
        const [ia, wa] = a.split(',').map(Number);
        const [ib, wb] = b.split(',').map(Number);
        return ia! - ib! || wa! - wb!;
      });
    return `:ital,wght@${tuples.join(';')}`;
  }
  const weights = [...new Set(fonts.map((font) => font.weight || 400))].sort((a, b) => a - b);
  if (weights.length > 1) return `:wght@${weights.join(';')}`;
  return weights[0] && weights[0] !== 400 ? `:wght@${weights[0]}` : '';
}

const EMPTY_SHARE_URLS: PublicShareUrls = { cssHref: '', linkSnippet: '', importSnippet: '', woff2Url: '' };

/** Build public share URLs with the opaque share token and without exposing raw ownerId. */
export function buildPublicShareUrls({
  cdnUrl,
  familyName,
  fonts,
  shareToken,
  ownerId,
  display = 'swap',
}: {
  cdnUrl?: string;
  familyName: string;
  fonts: Font[];
  shareToken?: string;
  ownerId?: string;
  display?: CssDisplayStrategy;
}): PublicShareUrls {
  if (!shareToken || !cdnUrl) return EMPTY_SHARE_URLS;
  let parsed: URL;
  try {
    parsed = new URL(cdnUrl);
  } catch {
    return EMPTY_SHARE_URLS;
  }

  const familyParam = encodeURIComponent(familyName).replace(/%20/g, '+');
  const cssHref = `${parsed.origin}/css2?family=${familyParam}${buildCss2Spec(fonts)}&display=${display}&token=${encodeURIComponent(shareToken)}`;
  const linkSnippet = `<link rel="stylesheet" href="${cssHref}">`;
  const importSnippet = `@import url('${cssHref}');`;

  const publicWoff2 = new URL(parsed.toString());
  if (ownerId) {
    const encodedPrefix = `/s/${encodeURIComponent(ownerId)}/`;
    const rawPrefix = `/s/${ownerId}/`;
    if (publicWoff2.pathname.startsWith(encodedPrefix)) {
      publicWoff2.pathname = `/s/${publicWoff2.pathname.slice(encodedPrefix.length)}`;
    } else if (publicWoff2.pathname.startsWith(rawPrefix)) {
      publicWoff2.pathname = `/s/${publicWoff2.pathname.slice(rawPrefix.length)}`;
    }
  }
  publicWoff2.searchParams.set('token', shareToken);
  return { cssHref, linkSnippet, importSnippet, woff2Url: publicWoff2.toString() };
}

export async function updateFamilyShare({
  getIdToken,
  familyId,
  action,
}: {
  getIdToken: () => Promise<string>;
  familyId: string;
  action: ShareAction;
}): Promise<FontFamilyShare> {
  const token = await getIdToken();
  const response = await fetch(`/api/v1/families/${encodeURIComponent(familyId)}/share`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action }),
  });
  const json = (await response.json()) as ApiEnvelope<{ share: FontFamilyShare }>;
  if (!response.ok || !json.data?.share) {
    throw new Error(json.error?.message || `Share update failed: ${response.status}`);
  }
  return json.data.share;
}

export async function downloadOriginalFont({
  getIdToken,
  familyId,
  fontId,
  filename,
}: {
  getIdToken: () => Promise<string>;
  familyId: string;
  fontId: string;
  filename?: string;
}): Promise<void> {
  const token = await getIdToken();
  const response = await fetch(
    `/api/v1/families/${encodeURIComponent(familyId)}/fonts/${encodeURIComponent(fontId)}/download`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) {
    throw new Error(`Download failed: ${response.status}`);
  }
  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename || `${fontId}.otf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
