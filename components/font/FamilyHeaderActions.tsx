'use client';

import { Download, Link2, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/Menu';
import { buttonClassName } from '@/components/ui/buttonStyles';
import { useAuth } from '@/lib/contexts/AuthContext';
import { toast } from '@/lib/ui/toast';
import { useFamilyDetailContext } from './FamilyDetailContext';
import { copyTextWithFallback } from './typePlaygroundCopy';

export default function FamilyHeaderActions() {
  const { state, actions } = useFamilyDetailContext();
  const { user } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      const { downloadFamilyZip } = await import('@/lib/utils/downloadFamilyZip');
      const ok = await downloadFamilyZip(state.family, user ? () => user.getIdToken() : undefined);
      if (!ok) toast.error('Could not download ZIP');
    } catch {
      toast.error('Could not download ZIP');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopyLink = async () => {
    const href = typeof window === 'undefined' ? '' : window.location.href;
    const ok = await copyTextWithFallback(href);
    if (ok) toast.success('Copied family link');
    else toast.error('Could not copy link');
  };

  return (
    <div className="ml-auto flex h-full shrink-0 items-center gap-1">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".ttf,.otf,.woff,.woff2,.zip"
        className="hidden"
        onChange={actions.addStyleFiles}
      />
      <Button
        type="button"
        size="nav"
        tone="plain"
        onClick={actions.focusPlayground}
      >
        Test in text
      </Button>
      <Button
        type="button"
        size="nav"
        disabled={isDownloading}
        onClick={() => void handleDownload()}
        icon={<Download size={13} aria-hidden="true" />}
      >
        {isDownloading ? 'Preparing…' : 'Download'}
      </Button>
      <Menu>
        <MenuTrigger
          aria-label="Family actions"
          className={buttonClassName({ size: 'icon', tone: 'plain' })}
        >
          <MoreHorizontal size={16} aria-hidden="true" />
        </MenuTrigger>
        <MenuContent side="bottom" align="end" sideOffset={6} className="min-w-44 p-1">
          <MenuItem
            value="add-style"
            className={buttonClassName({ size: 'menuItem', tone: 'plain' })}
            onSelect={() => inputRef.current?.click()}
          >
            <Plus size={14} aria-hidden="true" />
            Add style
          </MenuItem>
          <MenuItem
            value="download-zip"
            className={buttonClassName({ size: 'menuItem', tone: 'plain' })}
            onSelect={() => void handleDownload()}
          >
            <Download size={14} aria-hidden="true" />
            Download ZIP
          </MenuItem>
          <MenuItem
            value="copy-link"
            className={buttonClassName({ size: 'menuItem', tone: 'plain' })}
            onSelect={() => void handleCopyLink()}
          >
            <Link2 size={14} aria-hidden="true" />
            Copy link
          </MenuItem>
          <MenuSeparator className="my-1 border-t border-[var(--ink)]/20" />
          <MenuItem
            value="delete-family"
            destructive
            className={buttonClassName({ size: 'menuItem', tone: 'danger' })}
            onSelect={actions.requestDelete}
          >
            <Trash2 size={14} aria-hidden="true" />
            Delete family
          </MenuItem>
        </MenuContent>
      </Menu>
    </div>
  );
}
