'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/contexts/AuthContext';
import { toast } from '@/lib/ui/toast';
import type { FontFamily } from '@/models/font.models';
import { copyTextWithFallback } from './typePlaygroundCopy';

export default function FamilyFooter({ family }: { family: FontFamily }) {
  const { user } = useAuth();
  const [isDownloading, setIsDownloading] = useState(false);

  const meta = family.metadata;
  const history = meta?.historical_context;
  const metadataValues = [
    meta?.foundry,
    meta?.subClassification,
    meta?.license?.type,
    family.fonts[0]?.metadata?.version,
    family.uploadDate ? new Date(family.uploadDate).toLocaleDateString() : undefined,
    history?.period,
    history?.cultural_influence?.join(', '),
  ].filter((v): v is string => Boolean(v && v.trim()));

  const share = async () => {
    const href = typeof window === 'undefined' ? '' : window.location.href;
    const ok = await copyTextWithFallback(href);
    if (ok) toast.success('Copied family link');
    else toast.error('Could not copy link');
  };

  const download = async () => {
    setIsDownloading(true);
    try {
      const { downloadFamilyZip } = await import('@/lib/utils/downloadFamilyZip');
      const ok = await downloadFamilyZip(family, user ? () => user.getIdToken() : undefined);
      if (!ok) toast.error('Could not download ZIP');
    } catch {
      toast.error('Could not download ZIP');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <footer className="mt-10 rule-t pt-4 sm:pt-5 md:pt-6 text-sm sm:text-base">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        {metadataValues.length > 0 && <p className="text-sm opacity-75">{metadataValues.join(' · ')}</p>}
        <div className="flex gap-2 shrink-0 sm:ml-auto">
          <Button onClick={() => void download()} disabled={isDownloading} size="compact">
            {isDownloading ? 'Preparing…' : 'Download'}
          </Button>
          <Button onClick={() => void share()} size="compact">Copy link</Button>
        </div>
      </div>
    </footer>
  );
}
