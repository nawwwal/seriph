'use client';

import { useCallback } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useUploads } from '@/lib/contexts/UploadContext';
import { useGlobalImportDrop } from '@/lib/hooks/useGlobalImportDrop';
import { toast } from '@/lib/ui/toast';

export default function UploadSurface() {
  const { user } = useAuth();
  const { closeImport, upload } = useUploads().actions;
  const { isClientUploading: isUploading, isImportOpen } = useUploads().state;

  const onDrop = useCallback(
    (files: Parameters<typeof upload>[0]) => {
      if (isUploading) {
        toast.info('Upload already in progress');
        return;
      }
      if (files.length > 0) {
        closeImport();
        void upload(files);
      }
    },
    [closeImport, isUploading, upload],
  );

  const isDragging = useGlobalImportDrop({ disabled: !user, onDrop });

  if (!isDragging || isUploading || isImportOpen) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[60] grid place-items-center bg-[color-mix(in_srgb,var(--ink)_12%,transparent)]"
      data-global-import-overlay
    >
      <div className="rule rounded-[var(--radius)] bg-[var(--paper)] px-6 py-4 text-center theme-shadow-lg">
        <strong className="block text-lg uppercase">Drop to add fonts</strong>
        <span className="text-sm opacity-70">Files, folders, and ZIPs are welcome.</span>
      </div>
    </div>
  );
}
