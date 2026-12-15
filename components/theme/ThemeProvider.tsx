'use client';

import { createContext, use, useSyncExternalStore, type ReactNode } from 'react';
import { isThemeName, type ThemeName } from '@/lib/theme/themes';

export type { ThemeName };

interface ThemeContextType {
  theme: ThemeName;
  setTheme: (theme: ThemeName) => void;
  previewTheme: (theme: ThemeName) => void;
  clearPreviewTheme: (theme?: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_EVENT = 'seriph-theme-change';
const THEME_KEY = 'seriph-theme:v1';
const LEGACY_KEY = 'theme';
let paintedKey = '';

function readStoredTheme(): ThemeName {
  if (typeof window === 'undefined') return 'ink';
  try {
    const saved = window.localStorage.getItem(THEME_KEY) ?? window.localStorage.getItem(LEGACY_KEY);
    return isThemeName(saved) ? saved : 'ink';
  } catch {
    return 'ink';
  }
}

function paintTheme(next: ThemeName, preview: boolean) {
  if (typeof document === 'undefined') return;
  const key = `${next}:${preview ? '1' : '0'}`;
  if (paintedKey === key) return;
  paintedKey = key;
  const root = document.documentElement;
  root.dataset.themePreview = preview ? 'true' : 'false';
  root.setAttribute('data-theme', next);
}

function subscribe(onStoreChange: () => void) {
  const syncAndNotify = () => {
    paintTheme(readStoredTheme(), false);
    onStoreChange();
  };
  window.addEventListener('storage', syncAndNotify);
  window.addEventListener(THEME_EVENT, onStoreChange);
  return () => {
    window.removeEventListener('storage', syncAndNotify);
    window.removeEventListener(THEME_EVENT, onStoreChange);
  };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribe, readStoredTheme, () => 'ink' as ThemeName);

  const setTheme = (newTheme: ThemeName) => {
    paintTheme(newTheme, false);
    try {
      localStorage.setItem(THEME_KEY, newTheme);
      localStorage.removeItem(LEGACY_KEY);
    } catch {}
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  const previewTheme = (previewedTheme: ThemeName) => paintTheme(previewedTheme, true);
  const clearPreviewTheme = (committedTheme?: ThemeName) =>
    paintTheme(committedTheme ?? readStoredTheme(), false);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, previewTheme, clearPreviewTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = use(ThemeContext);
  if (!context) throw new Error('useTheme must be used within a ThemeProvider');
  return context;
}
