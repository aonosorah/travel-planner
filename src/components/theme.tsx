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
    dark: false, background: '#F8EFE2', surface: '#EFE1D1', ink: '#342219', muted: '#725A4D',
    accent: '#A7402B', onAccent: '#FFFFFF', accentSoft: '#EBD2C1', border: '#DDC9B5', danger: '#A32428',
    radius: 18, headingFont: serif,
  },
  soft: {
    id: 'soft', name: 'Soft Social', description: 'Blush, lavender and an airy social layout.',
    dark: false, background: '#FBF4F2', surface: '#FFFCFB', ink: '#292435', muted: '#6E6378',
    accent: '#783CB6', onAccent: '#FFFFFF', accentSoft: '#F0DFF7', border: '#E9DCE8', danger: '#A32443',
    radius: 26,
  },
  night: {
    id: 'night', name: 'Night Passport', description: 'Ink navy, mint accents and after-dark photography.',
    dark: true, background: '#121725', surface: '#202736', ink: '#F6F7FB', muted: '#B6C0CF',
    accent: '#A0F2CF', onAccent: '#10281F', accentSoft: '#263B38', border: '#364052', danger: '#FFAAAC',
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
