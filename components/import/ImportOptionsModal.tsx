'use client';

import { FileInput, FileInputDropzone, FileInputTrigger } from '@ui-sdk/react/file-input';
import { FolderUp, Upload } from 'lucide-react';
import { useRef, type ChangeEvent, type InputHTMLAttributes } from 'react';
import { Button } from '@/components/ui/Button';
import { buttonClassName } from '@/components/ui/buttonStyles';
import { Dialog } from '@/components/ui/Dialog';
import { useUploads } from '@/lib/contexts/UploadContext';
import { toast } from '@/lib/ui/toast';
import { filesFromInput } from '@/utils/walkDirectoryEntries';

export default function ImportOptionsModal() {
  const { state, actions } = useUploads();
  const folderInput = useRef<HTMLInputElement>(null);

  const startUpload = (files: File[]) => {
    if (files.length === 0) return;
    actions.closeImport();
    void actions.upload(filesFromInput(files));
  };

  const handleFolderSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    startUpload(files);
  };

  return (
    <Dialog.Root
      open={state.isImportOpen}
      onOpenChange={(open) => {
        if (!open) actions.closeImport();
      }}
    >
      <Dialog.Panel title="Add fonts" size="sm">
        <div className="space-y-3">
          <FileInput
            multiple
            accept=".ttf,.otf,.woff,.woff2,.zip"
            disabled={state.isClientUploading}
            value={[]}
            onValueChange={(files) => startUpload(files)}
            onReject={(rejected) => {
              if (rejected.length > 0) {
                toast.error('Only TTF, OTF, WOFF, WOFF2, or ZIP files are supported.');
              }
            }}
          >
            <FileInputDropzone className="grid w-full place-items-center gap-3 border border-dashed border-[var(--ink)]/45 bg-[color-mix(in_srgb,var(--ink)_3%,transparent)] rounded-[var(--radius)] px-5 py-8 text-center transition-colors hover:border-[var(--ink)] hover:bg-[var(--control-track)] data-[dragging]:border-[var(--ink)] data-[dragging]:bg-[var(--control-track)]">
              <Upload size={22} className="opacity-75" aria-hidden="true" />
              <div>
                <strong className="block text-sm font-extrabold uppercase tracking-wide">
                  {state.isClientUploading ? 'Upload in progress' : 'Drop fonts or ZIPs'}
                </strong>
                <p className="mt-1 text-xs opacity-65">TTF, OTF, WOFF, WOFF2, or ZIP</p>
              </div>
              <FileInputTrigger className={buttonClassName({ size: 'mdText', tone: 'solid' })}>
                Choose font files
              </FileInputTrigger>
            </FileInputDropzone>
          </FileInput>
          <Button
            type="button"
            disabled={state.isClientUploading}
            onClick={() => folderInput.current?.click()}
            icon={<FolderUp size={15} aria-hidden="true" />}
            size="textIcon"
            tone="plain"
            className="w-full justify-center py-2 opacity-75 hover:opacity-100 disabled:opacity-40"
          >
            Choose folder
          </Button>
        </div>
        <input
          ref={folderInput}
          hidden
          type="file"
          multiple
          onChange={handleFolderSelected}
          {...({ webkitdirectory: '', directory: '' } as InputHTMLAttributes<HTMLInputElement>)}
        />
      </Dialog.Panel>
    </Dialog.Root>
  );
}
