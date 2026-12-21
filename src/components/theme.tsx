import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

export type ThemeId = 'editorial' | 'soft' | 'night';
export type Theme = {
  id: ThemeId; name: string; description: string; dark: boolean;
  background: string; surface: string; ink: string; muted: string; accent: string;
  onAccent: string; accentSoft: string; border: string; danger: string;
  radius: number; headingFont?: string;
};

const serif = Platform.select({ android: 'serif', ios: 'Georgia', web: 'Georgia, serif', default: 'serif' });

export const themes: Record<ThemeId, Theme> = {
  editorial: {
    id: 'editorial', name: 'Editorial Explorer', description: 'Warm ivory, terracotta and editorial typography.',
    dark: false, background: '#F6F0E7', surface: '#FFF9F0', ink: '#30231B', muted: '#705D50',
    accent: '#9D442F', onAccent: '#FFFFFF', accentSoft: '#F3E0D3', border: '#E2D2C1', danger: '#A32428',
    radius: 13, headingFont: serif,
  },
  soft: {
    id: 'soft', name: 'Soft Social', description: 'Blush, lavender and an airy social layout.',
    dark: false, background: '#F9F4F6', surface: '#FFFFFF', ink: '#2B2638', muted: '#6D6179',
    accent: '#713DA5', onAccent: '#FFFFFF', accentSoft: '#F0E5F9', border: '#E9DFEB', danger: '#A32443',
    radius: 26,
  },
  night: {
    id: 'night', name: 'Night Passport', description: 'Ink navy, mint accents and after-dark photography.',
    dark: true, background: '#101622', surface: '#1B2534', ink: '#F4F6FB', muted: '#B9C5D5',
    accent: '#A2F0CD', onAccent: '#122B23', accentSoft: '#223D3A', border: '#344354', danger: '#FFAAAC',
    radius: 22,
  },
};

const KEY = 'gachi:theme-v1';
type ThemeContextValue = { theme: Theme; selectTheme: (id: ThemeId) => void; ready: boolean; error: string };
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<ThemeId>('soft');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const writes = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(KEY).then(saved => {
      if (active && (saved === 'editorial' || saved === 'soft' || saved === 'night')) setId(saved);
    }).catch(() => {
      if (active) setError('Theme storage is unavailable. You can still switch themes.');
    }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  function selectTheme(next: ThemeId) {
    if (!ready) return;
    setId(next);
    setError('');
    // Serialize writes so the final selected theme wins even when switching quickly.
    writes.current = writes.current.then(() => AsyncStorage.setItem(KEY, next)).catch(() => {
      setError('Your theme could not be saved. It will remain active for this session.');
    });
  }

  return <ThemeContext.Provider value={{ theme: themes[id], selectTheme, ready, error }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('ThemeProvider is required');
  return context;
}
