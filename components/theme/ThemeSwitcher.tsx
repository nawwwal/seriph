'use client';

import { useCallback, useState } from 'react';
import { Popover } from '@/components/ui/Popover';
import { themeMetaFor } from '@/lib/theme/themeMeta';
import type { ThemeName } from '@/lib/theme/themes';
import { useTheme } from './ThemeProvider';
import ThemeSwitcherPanel from './ThemeSwitcherPanel';
import ThemeSwitcherTrigger from './ThemeSwitcherTrigger';

export default function ThemeSwitcher({ side = 'top' }: { side?: 'top' | 'bottom' }) {
  const { theme, setTheme, previewTheme, clearPreviewTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const committed = themeMetaFor(theme);

  const chooseTheme = useCallback(
    (next: ThemeName) => {
      setTheme(next);
      setOpen(false);
      clearPreviewTheme(next);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(10);
      }
    },
    [clearPreviewTheme, setTheme],
  );

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      if (nextOpen) {
        previewTheme(theme);
        return;
      }
      clearPreviewTheme(theme);
    },
    [clearPreviewTheme, previewTheme, theme],
  );

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <ThemeSwitcherTrigger open={open} current={committed} />
      <ThemeSwitcherPanel
        committedValue={theme}
        side={side}
        onPreview={previewTheme}
        onCommit={chooseTheme}
      />
    </Popover>
  );
}
