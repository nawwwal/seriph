'use client';

import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { buttonClassName } from '@/components/ui/buttonStyles';
import { TextInput } from '@/components/ui/TextInput';

interface DeleteFamiliesDialogProps {
  count: number;
  familyNames?: string[];
  isDeleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function DeleteFamiliesDialog({
  count,
  familyNames,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}: DeleteFamiliesDialogProps) {
  const [confirmation, setConfirmation] = useState('');
  const isSingle = count === 1;
  const targetName = familyNames?.[0]?.trim();
  const canConfirm = !isDeleting && (isSingle || confirmation.trim().toUpperCase() === 'DELETE');

  return (
    <AlertDialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !isDeleting) onCancel();
      }}
    >
      <AlertDialog.Panel dismissible={!isDeleting}>
        <AlertDialog.Title className="text-2xl font-black tracking-normal">
          {isSingle
            ? `Delete ${targetName ? `“${targetName}”` : 'this family'}?`
            : `Delete ${count} families?`}
        </AlertDialog.Title>
        <AlertDialog.Description className="mt-3 text-sm leading-snug">
          {isSingle
            ? 'This permanently removes the family and its uploaded font files.'
            : 'This permanently removes all selected families and their uploaded font files. Type DELETE to confirm.'}
        </AlertDialog.Description>
        {!isSingle && (
          <Field className="mt-3" invalid={Boolean(error)}>
            <FieldLabel className="block text-xs font-bold uppercase tracking-wide opacity-75">
              Type DELETE to confirm
            </FieldLabel>
            <TextInput
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === 'Enter' && canConfirm) {
                  event.preventDefault();
                  onConfirm();
                }
              }}
              size="confirm"
              autoFocus
            />
            {error && <FieldError className="mt-2 text-sm font-bold text-[var(--danger)]">{error}</FieldError>}
          </Field>
        )}
        {isSingle && error && (
          <div role="alert" className="mt-3 text-sm font-bold text-[var(--danger)]">{error}</div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <AlertDialog.Close
            disabled={isDeleting}
            className={buttonClassName({ size: 'iconText' })}
          >
            Cancel
          </AlertDialog.Close>
          <Button
            type="button"
            onClick={onConfirm}
            className="disabled:opacity-45"
            disabled={!canConfirm}
            icon={<Trash2 size={15} aria-hidden="true" />}
            size="iconText"
            tone="danger"
            data-agent-confirm={isSingle ? 'delete-family' : 'delete-families'}
          >
            {isDeleting ? 'Deleting…' : 'Delete'}
          </Button>
        </div>
      </AlertDialog.Panel>
    </AlertDialog.Root>
  );
}
