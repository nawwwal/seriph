'use client';

import { Avatar as SdkAvatar, AvatarFallback, AvatarImage } from '@ui-sdk/react/avatar';

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  email?: string | null;
}

export function UserAvatar({ src, name, email }: UserAvatarProps) {
  const initialSource = (name || email || 'U').trim();
  const initial = initialSource ? initialSource.charAt(0).toUpperCase() : 'U';
  const label = name || email || 'Account';

  return (
    <SdkAvatar className="flex h-full w-full items-center justify-center overflow-hidden">
      {src ? (
        <AvatarImage
          src={src}
          alt={label}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : null}
      <AvatarFallback className="flex h-full w-full items-center justify-center text-[11px] font-bold uppercase">
        {initial}
      </AvatarFallback>
    </SdkAvatar>
  );
}
