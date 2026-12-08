'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export type ColorTheme = 'light' | 'dark';
const THEME_KEY = 'ihtcms-color-theme-v1';

export function useColorTheme() {
  const [theme, setTheme] = useState<ColorTheme>('light');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') setTheme(saved);
    } catch {
      // Keep the default theme when browser storage is unavailable.
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Theme remains active for this page even when it cannot be persisted.
    }
  }, [ready, theme]);

  return { theme, toggleTheme: () => setTheme((current) => current === 'light' ? 'dark' : 'light') };
}

export function ThemeToggleButton({ theme, onToggle }: { theme: ColorTheme; onToggle: () => void }) {
  const nextLabel = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <button className="icon-button theme-toggle" type="button" onClick={onToggle} aria-label={nextLabel} title={nextLabel} aria-pressed={theme === 'dark'}>
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
