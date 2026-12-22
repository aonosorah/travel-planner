import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Fail closed on missing configuration or any non-publishable key.
function makeClient(): SupabaseClient | null {
  if (!url || !key || !key.startsWith('sb_publishable_')) return null;
  try {
    if (new URL(url).protocol !== 'https:') return null;
    return createClient(url, key, {
      auth: {
        storage: Platform.OS === 'web' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  } catch {
    return null;
  }
}
export const supabase = makeClient();

export function temporaryAuthClient() {
  if (!url || !key || !supabase) throw new Error('Connect Supabase first.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'gachi-temporary-auth' } });
}
