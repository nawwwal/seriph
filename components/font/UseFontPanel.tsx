'use client';

import { useMemo, useState } from 'react';
import type { FontFamily, FontFamilyShare } from '@/models/font.models';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/contexts/AuthContext';
import {
  buildPublicShareUrls,
  downloadOriginalFont,
  updateFamilyShare,
  type ShareAction,
} from '@/lib/api/familyShare';
import { toast } from '@/lib/ui/toast';
import { useOptionalFamilyDetail } from './FamilyDetailContext';
import { copyTextWithFallback } from './typePlaygroundCopy';
import { isItalicFace } from './typePlaygroundState';
import CopyRow from './CopyRow';

export default function UseFontPanel({ family }: { family: FontFamily }) {
  const ctx = useOptionalFamilyDetail();
  const { user } = useAuth();
  const activeFace = ctx?.state.selectedFace;
  const [shareOverride, setShareOverride] = useState<{ familyId: string; share: FontFamilyShare } | null>(null);
  const [isUpdatingShare, setIsUpdatingShare] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const share = shareOverride?.familyId === family.id
    ? shareOverride.share
    : (family.share ?? { enabled: false });

  const targetFace = useMemo(() => {
    const fonts = family.fonts || [];
    return activeFace ?? fonts.find((f) => f.weight === 400 && !isItalicFace(f)) ?? fonts[0];
  }, [activeFace, family.fonts]);

  const cdnUrl = typeof targetFace?.metadata?.cdnUrl === 'string' ? targetFace.metadata.cdnUrl : undefined;
  const hasDownload = Boolean(
    targetFace &&
    (typeof targetFace.metadata?.downloadUrl === 'string' || typeof targetFace.metadata?.cdnUrl === 'string'),
  );

  const shareUrls = useMemo(
    () =>
      buildPublicShareUrls({
        cdnUrl,
        familyName: family.name,
        fonts: family.fonts || [],
        shareToken: share.enabled ? share.token : undefined,
        ownerId: family.ownerId,
      }),
    [cdnUrl, family.fonts, family.name, family.ownerId, share.enabled, share.token],
  );

  if (!cdnUrl && !hasDownload) return null;

  const copy = async (value: string, label: string) => {
    const ok = await copyTextWithFallback(value);
    if (ok) toast.success(`Copied ${label}`);
    else toast.error(`Could not copy ${label}`);
  };

  const handleShareAction = async (action: ShareAction) => {
    if (!user) {
      toast.error('Sign in to manage sharing');
      return;
    }
    setIsUpdatingShare(true);
    try {
      const next = await updateFamilyShare({
        getIdToken: () => user.getIdToken(),
        familyId: family.id,
        action,
      });
      setShareOverride({ familyId: family.id, share: next });
      if (action === 'enable') toast.success('Public CSS embed link enabled');
      else if (action === 'rotate') toast.success('Share token rotated');
      else toast.success('Public CSS embed link disabled');
    } catch {
      toast.error('Could not update sharing settings');
    } finally {
      setIsUpdatingShare(false);
    }
  };

  const handleDownload = async () => {
    if (!user || !targetFace) {
      toast.error('Sign in to download original font');
      return;
    }
    setIsDownloading(true);
    try {
      await downloadOriginalFont({
        getIdToken: () => user.getIdToken(),
        familyId: family.id,
        fontId: targetFace.id,
        filename: targetFace.filename,
      });
    } catch {
      toast.error('Could not download original font');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <section className="mt-6 rule p-4 rounded-[var(--radius)]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs uppercase font-bold opacity-70">
            {share.enabled ? 'Public CSS sharing: On' : 'Public CSS sharing: Off (Private)'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="compact"
              disabled={isUpdatingShare}
              onClick={() => void handleShareAction(share.enabled ? 'disable' : 'enable')}
            >
              {share.enabled ? 'Disable sharing' : 'Enable public CSS link'}
            </Button>
            {share.enabled && (
              <Button
                type="button"
                size="compact"
                disabled={isUpdatingShare}
                onClick={() => void handleShareAction('rotate')}
              >
                Rotate token
              </Button>
            )}
          </div>
        </div>

        {share.enabled && shareUrls.linkSnippet ? (
          <div className="space-y-2">
            <CopyRow label="CSS" value={shareUrls.linkSnippet} onCopy={(v) => void copy(v, 'CSS link')} />
            {shareUrls.woff2Url && (
              <CopyRow label="WOFF2" value={shareUrls.woff2Url} onCopy={(v) => void copy(v, 'WOFF2 URL')} />
            )}
          </div>
        ) : (
          <p className="text-xs opacity-65">
            This family is private. Enable public CSS sharing to generate a revocable embed link.
          </p>
        )}

        {hasDownload && (
          <div className="flex items-center pt-1">
            <Button
              type="button"
              size="compact"
              disabled={isDownloading}
              onClick={() => void handleDownload()}
            >
              {isDownloading ? 'Downloading…' : 'Download original'}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
