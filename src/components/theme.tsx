import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

export type ThemeId = 'editorial' | 'soft' | 'night';
export type ColorIntensity = 'original' | 'soft';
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

// Lower-luminance surfaces and muted accents reduce glare while preserving readable text.
const mutedThemes: Record<ThemeId, Theme> = {
  editorial: {
    ...themes.editorial, background: '#DCD2C4', surface: '#E3D9CB',
    muted: '#635045', accent: '#795043', onAccent: '#F2EDE6',
    accentSoft: '#E0CFC3', border: '#C2B6A8',
  },
  soft: {
    ...themes.soft, background: '#E0D8E0', surface: '#EBE3E9',
    muted: '#60536D', accent: '#6C527C', onAccent: '#F4EFF4',
    accentSoft: '#E2D5E6', border: '#C8BCCB',
  },
  night: { ...themes.night, accent: '#88B0A2', accentSoft: '#263A37' },
};

export function getTheme(id: ThemeId, intensity: ColorIntensity): Theme {
  return intensity === 'soft' ? mutedThemes[id] : themes[id];
}

const KEY = 'gachi:theme-v1';
const INTENSITY_KEY = 'gachi:color-intensity-v1';
type ThemeContextValue = {
  theme: Theme; selectTheme: (id: ThemeId) => void;
  intensity: ColorIntensity; selectIntensity: (next: ColorIntensity) => void;
  ready: boolean; error: string;
};
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<ThemeId>('soft');
  const [intensity, setIntensity] = useState<ColorIntensity>('original');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const writes = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    AsyncStorage.multiGet([KEY, INTENSITY_KEY]).then(entries => {
      const saved = entries.find(([key]) => key === KEY)?.[1];
      const savedIntensity = entries.find(([key]) => key === INTENSITY_KEY)?.[1];
      if (active && (saved === 'editorial' || saved === 'soft' || saved === 'night')) setId(saved);
      if (active && (savedIntensity === 'original' || savedIntensity === 'soft')) setIntensity(savedIntensity);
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

  function selectIntensity(next: ColorIntensity) {
    if (!ready) return;
    setIntensity(next);
    setError('');
    writes.current = writes.current.then(() => AsyncStorage.setItem(INTENSITY_KEY, next)).catch(() => {
      setError('Your color preference could not be saved. It will remain active for this session.');
    });
  }

  return <ThemeContext.Provider value={{ theme: getTheme(id, intensity), selectTheme, intensity, selectIntensity, ready, error }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('ThemeProvider is required');
  return context;
}
