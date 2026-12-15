'use client';

import { useState } from 'react';
import { UserAvatar } from '@/components/ui/Avatar';
import { buttonClassName } from '@/components/ui/buttonStyles';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/Menu';
import { useAuth } from '@/lib/contexts/AuthContext';

export default function ProfileMenu() {
  const { user, signOut } = useAuth();
  const [openForUserId, setOpenForUserId] = useState<string | null>(null);
  const userId = user?.uid ?? null;
  const isOpen = openForUserId === userId;

  if (!user) return null;
  const accountLabel = user.displayName || user.email || 'Account';

  return (
    <Menu
      open={isOpen}
      onOpenChange={(open) => setOpenForUserId(open ? user.uid : null)}
      modal={false}
    >
      <MenuTrigger
        aria-label={`Account menu for ${accountLabel}`}
        className={buttonClassName({ size: 'avatar', tone: 'plain' })}
      >
        <UserAvatar src={user.photoURL} name={user.displayName} email={user.email} />
      </MenuTrigger>
      <MenuContent side="top" align="end" sideOffset={10} className="w-48 overflow-hidden">
        <div className="truncate px-3 py-2 text-xs font-bold uppercase tracking-wide opacity-70">
          {accountLabel}
        </div>
        <MenuItem
          value="sign-out"
          onSelect={() => {
            setOpenForUserId(null);
            void signOut();
          }}
          className={buttonClassName({ size: 'profileMenuItem' })}
        >
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
