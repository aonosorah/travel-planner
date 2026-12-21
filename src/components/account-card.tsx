import { useEffect, useState } from 'react';
import { Text, TextInput } from 'react-native';
import { useAuth } from './auth';
import { useTheme } from './theme';
import { Button, Card, useAppStyles } from './ui';
import { supabase } from '../lib/supabase';

export default function AccountCard() {
  const { session } = useAuth();
  return <AccountContent key={session?.user.id ?? "guest"} />;
}

function AccountContent() {
  const { configured, loading, session } = useAuth();
  const { theme } = useTheme();
  const styles = useAppStyles();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [working, setWorking] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const userId = session?.user.id;
  useEffect(() => {
    if (!supabase || !userId) return;
    let active = true;
    supabase.from('profiles').select('username, display_name').eq('id', userId).single().then(({ data, error }) => {
      if (!active) return;
      if (error) setError('Could not load your profile. Check that the database migration was applied.');
      else {
        setUsername(data.username ?? '');
        setName(data.display_name ?? '');
        setProfileLoaded(true);
      }
    });
    return () => { active = false; };
  }, [userId]);

  async function authenticate() {
    if (!supabase || working || !email.trim() || password.length < 8) return;
    setError(''); setNotice(''); setWorking(true);
    try {
      const result = mode === 'signup'
        ? await supabase.auth.signUp({ email: email.trim(), password })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) { setError(result.error.message); return; }
      setPassword('');
      if (mode === 'signup' && !result.data.session) {
        setMode('signin');
        setNotice('Check your inbox to confirm your email, then return here and sign in.');
      }
    } catch { setError('Unable to reach the authentication service. Please try again.'); }
    finally { setWorking(false); }
  }

  async function saveProfile() {
    if (!supabase || !userId || !profileLoaded || working) return;
    const handle = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(handle)) {
      setError('Use 3–24 lowercase letters, numbers or underscores.'); return;
    }
    setWorking(true); setError(''); setNotice('');
    try {
      const result = await supabase.from('profiles').update({ username: handle, display_name: name.trim() || null }).eq('id', userId).select('id').single();
      if (result.error) setError(result.error.code === '23505' ? 'That username is taken.' : result.error.message);
      else { setUsername(handle); setNotice('Profile saved.'); }
    } catch { setError('Unable to save your profile. Please try again.'); }
    finally { setWorking(false); }
  }

  async function signOut() {
    if (!supabase || working) return;
    setWorking(true); setError(''); setNotice('');
    try {
      const result = await supabase.auth.signOut({ scope: 'local' });
      if (result.error) setError(result.error.message);
      else setPassword('');
    } catch { setError('Unable to sign out. Please try again.'); }
    finally { setWorking(false); }
  }

  if (!configured) return <Card>
    <Text style={styles.cardTitle}>Your account</Text>
    <Text style={styles.subtitle}>Local preview. Connect a Supabase project to enable accounts. Nothing is published or shared yet.</Text>
  </Card>;
  if (loading) return <Card><Text style={styles.subtitle}>Loading your account…</Text></Card>;
  const feedback = <>
    {error ? <Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text> : null}
    {notice ? <Text accessibilityRole="alert" style={styles.subtitle}>{notice}</Text> : null}
  </>;
  if (session) return <Card>
    <Text style={styles.cardTitle}>Your account</Text>
    <Text style={styles.subtitle}>{session.user.email}</Text>
    <Text style={styles.label}>Username</Text>
    <TextInput accessibilityLabel="Username" autoCapitalize="none" autoCorrect={false} style={styles.input} value={username} onChangeText={setUsername} maxLength={24} editable={profileLoaded && !working} placeholder="your_username" placeholderTextColor={theme.muted} />
    <Text style={styles.label}>Display name</Text>
    <TextInput accessibilityLabel="Display name" style={styles.input} value={name} onChangeText={setName} maxLength={80} editable={profileLoaded && !working} placeholder="Your name" placeholderTextColor={theme.muted} />
    <Button label="Save profile" onPress={saveProfile} disabled={!profileLoaded || working} />
    <Button label="Sign out" onPress={signOut} disabled={working} />
    {feedback}
  </Card>;
  return <Card>
    <Text style={styles.cardTitle}>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</Text>
    <Text style={styles.subtitle}>Your local drafts stay on this device. New account trips are saved separately.</Text>
    <Text style={styles.label}>Email</Text>
    <TextInput accessibilityLabel="Email" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" style={styles.input} value={email} onChangeText={setEmail} editable={!working} placeholder="you@example.com" placeholderTextColor={theme.muted} />
    <Text style={styles.label}>Password (at least 8 characters)</Text>
    <TextInput accessibilityLabel="Password" secureTextEntry autoCapitalize="none" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} style={styles.input} value={password} onChangeText={setPassword} editable={!working} placeholder="Your password" placeholderTextColor={theme.muted} />
    <Button label={working ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'} onPress={authenticate} disabled={working || !email.trim() || password.length < 8} />
    <Button label={mode === 'signin' ? 'Create an account instead' : 'Back to sign in'} onPress={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setNotice(''); }} disabled={working} />
    {feedback}
  </Card>;
}
