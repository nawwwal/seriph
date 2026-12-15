'use client';

import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from '@ui-sdk/react/password-input';
import { Eye, EyeOff } from 'lucide-react';
import { textInputClassName } from './textInputStyles';

interface PasswordFieldProps {
  value: string;
  onValueChange: (value: string) => void;
  autoComplete?: 'current-password' | 'new-password';
  required?: boolean;
  minLength?: number;
  disabled?: boolean;
}

export function PasswordField({
  value,
  onValueChange,
  autoComplete = 'current-password',
  required = true,
  minLength = 8,
  disabled,
}: PasswordFieldProps) {
  return (
    <PasswordInput
      value={value}
      onValueChange={onValueChange}
      autoComplete={autoComplete}
      required={required}
      disabled={disabled}
      className="relative flex items-center"
    >
      <PasswordInputControl
        minLength={minLength}
        pattern={minLength > 0 ? `.{${minLength},}` : undefined}
        className={textInputClassName({ className: 'pr-10', size: 'form' })}
      />
      <PasswordInputToggle
        aria-label="Toggle visibility"
        className="absolute right-2 inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius)] opacity-65 hover:opacity-100 theme-focus-ring"
      >
        {(state) =>
          state.visible ? (
            <EyeOff size={16} aria-hidden="true" />
          ) : (
            <Eye size={16} aria-hidden="true" />
          )
        }
      </PasswordInputToggle>
    </PasswordInput>
  );
}
