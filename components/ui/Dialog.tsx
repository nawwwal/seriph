'use client';

import {
  Dialog as SdkDialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@ui-sdk/react/dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { buttonClassName } from './buttonStyles';

export type DialogSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<DialogSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
};

interface DialogPanelProps {
  title?: string;
  description?: string;
  size?: DialogSize;
  children: ReactNode;
}

function Panel({ title, description, size = 'md', children }: DialogPanelProps) {
  return (
    <>
      <DialogBackdrop />
      <DialogContent className={`w-[calc(100vw-2rem)] ${SIZE_CLASSES[size]} p-5 sm:p-6 outline-none`}>
        <DialogClose
          className={buttonClassName({ size: 'modalClose', tone: 'plain' })}
          aria-label="Close dialog"
        >
          <X size={20} aria-hidden="true" />
        </DialogClose>
        {title && (
          <DialogTitle className="mb-4 pr-8 text-2xl font-bold uppercase tracking-tight">
            {title}
          </DialogTitle>
        )}
        {description && (
          <DialogDescription className="mb-4 text-sm opacity-75">
            {description}
          </DialogDescription>
        )}
        {children}
      </DialogContent>
    </>
  );
}

export const Dialog = {
  Root: SdkDialog,
  Trigger: DialogTrigger,
  Panel,
  Title: DialogTitle,
  Description: DialogDescription,
  Close: DialogClose,
};
