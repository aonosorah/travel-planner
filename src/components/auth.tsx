import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

type AuthState = { session: Session | null; loading: boolean; configured: boolean };
const AuthContext = createContext<AuthState>({ session: null, loading: true, configured: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!supabase);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    // INITIAL_SESSION is emitted once the SDK restores persisted authentication.
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, updatedSession) => {
      setSession(updatedSession);
      setLoading(false);
    });
    const updateRefresh = (state: string | null | undefined) => {
      if (state === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    };
    const appState = Platform.OS === 'web' ? null : AppState.addEventListener('change', updateRefresh);
    if (appState) updateRefresh(AppState.currentState);
    return () => {
      subscription.unsubscribe();
      appState?.remove();
      if (Platform.OS !== 'web') client.auth.stopAutoRefresh();
    };
  }, []);
  return <AuthContext.Provider value={{ session, loading, configured: !!supabase }}>{children}</AuthContext.Provider>;
}

export function useAuth() { return useContext(AuthContext); }
