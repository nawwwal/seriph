'use client';

import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from '@ui-sdk/react/toast';
import { X } from 'lucide-react';
import { buttonClassName } from './buttonStyles';

export function SeriphToastRegion() {
  return (
    <ToastRegion side="bottom" align="center" aria-label="Notifications">
      {(item) => (
        <Toast>
          <div className="min-w-0 flex-1">
            <ToastTitle className="text-xs font-extrabold uppercase tracking-wide" />
            {item.description && (
              <ToastDescription className="mt-0.5 text-xs opacity-75" />
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {item.action && (
              <ToastAction className={buttonClassName({ size: 'sm', tone: 'solid' })} />
            )}
            <ToastClose
              aria-label="Dismiss notification"
              className={buttonClassName({ size: 'icon', tone: 'plain' })}
            >
              <X size={14} aria-hidden="true" />
            </ToastClose>
          </div>
        </Toast>
      )}
    </ToastRegion>
  );
}
