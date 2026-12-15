'use client';

import { Button as SdkButton, type ButtonProps as SdkButtonProps } from '@ui-sdk/react/button';
import type { ReactNode } from 'react';
import { buttonClassName, type ButtonIconPosition, type ButtonSize, type ButtonTone } from './buttonStyles';

export interface ButtonProps extends Omit<SdkButtonProps, 'children' | 'className'> {
  children?: ReactNode;
  className?: string;
  icon?: ReactNode;
  iconPosition?: ButtonIconPosition;
  size?: ButtonSize;
  tone?: ButtonTone;
}

export function Button({
  children,
  className,
  icon,
  iconPosition = 'start',
  size = 'md',
  tone = 'default',
  ...props
}: ButtonProps) {
  return (
    <SdkButton
      className={buttonClassName({ className, iconPosition: icon ? iconPosition : 'none', size, tone })}
      {...props}
    >
      {icon && iconPosition === 'start' && icon}
      {children}
      {icon && iconPosition === 'end' && icon}
    </SdkButton>
  );
}
