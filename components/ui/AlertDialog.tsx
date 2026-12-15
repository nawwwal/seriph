'use client';

import {
  AlertDialog as SdkAlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import { X } from 'lucide-react';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { buttonClassName } from './buttonStyles';

function Panel({
  children,
  initialFocus,
  dismissible = true,
}: {
  children: ReactNode;
  initialFocus?: ComponentPropsWithoutRef<typeof AlertDialogContent>['initialFocus'];
  dismissible?: boolean;
}) {
  return (
    <>
      <AlertDialogBackdrop />
      <AlertDialogContent
        initialFocus={initialFocus}
        className="w-[calc(100vw-2rem)] max-w-md p-5 outline-none"
      >
        {dismissible && (
          <AlertDialogClose
            className={buttonClassName({ size: 'modalClose', tone: 'plain' })}
            aria-label="Close"
          >
            <X size={16} aria-hidden="true" />
          </AlertDialogClose>
        )}
        {children}
      </AlertDialogContent>
    </>
  );
}

export const AlertDialog = {
  Root: SdkAlertDialog,
  Trigger: AlertDialogTrigger,
  Panel,
  Title: AlertDialogTitle,
  Description: AlertDialogDescription,
  Close: AlertDialogClose,
};
