'use client';

import { Input as SdkInput } from '@ui-sdk/react/input';
import type { ComponentPropsWithRef } from 'react';
import { textInputClassName, type TextInputSize } from './textInputStyles';

type SdkInputProps = ComponentPropsWithRef<typeof SdkInput>;

export interface TextInputProps extends Omit<SdkInputProps, 'size' | 'className'> {
  size?: TextInputSize;
  className?: string;
}

export function TextInput({ className, size = 'form', ...props }: TextInputProps) {
  return <SdkInput className={textInputClassName({ className, size })} {...props} />;
}
