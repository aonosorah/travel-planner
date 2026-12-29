import { useLocale } from "../components/locale";
import { TravelerAvatar } from '../components/traveler-avatar';
import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '../components/auth';
import { useFriendRequestBadge } from '../components/friend-request-badge';
import { useTheme } from '../components/theme';
import { Button, Card, EmptyState, Heading, Screen, useAppStyles } from '../components/ui';
import { acceptFriend, loadConnections, removeConnection, requestFriend, searchProfiles, type Connection, type PublicProfile } from '../lib/friends';

function errorText(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return 'Something went wrong. Please try again.';
}

function Person({ person }: { person: PublicProfile | null }) {
  const { theme } = useTheme();
  const display = person?.display_name || person?.username || 'Traveler';
  return <Pressable accessibilityRole="button" accessibilityLabel={'View profile of '+display} disabled={!person} onPress={()=>{if(person)router.push({pathname:'/traveler/[userId]',params:{userId:person.id}});}} style={{ flexDirection:'row',alignItems:'center',gap:12,flex:1,minWidth:150 }}>
    <TravelerAvatar name={display} path={person?.avatar_path} size={44}/>
    <View style={{flex:1,gap:3}}>
      <Text style={{color:theme.ink,fontSize:16,fontWeight:'700'}}>{display}</Text>
      {person?.username?<Text style={{color:theme.muted,fontSize:13}}>@{person.username}</Text>:null}
    </View>
    {person&&<Feather name="chevron-right" size={16} color={theme.muted}/>}
  </Pressable>;
}

function SmallAction({ label, onPress, disabled, primary = false, destructive = false }: {
  label: string; onPress: () => void; disabled: boolean; primary?: boolean; destructive?: boolean;
}) {
  const { theme } = useTheme();
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({ pressed }) => ({
    borderRadius: 18, paddingHorizontal: 13, paddingVertical: 9, minHeight: 44, justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: primary ? theme.accent : theme.border,
    backgroundColor: primary ? theme.accent : theme.background, opacity: disabled || pressed ? 0.6 : 1,
  })}>
    <Text style={{ color: primary ? theme.onAccent : destructive ? theme.danger : theme.ink, fontWeight: '600', fontSize: 13 }}>{label}</Text>
  </Pressable>;
}

export default function Friends() {
  const {t:tr}=useLocale();
  const { session, loading, configured } = useAuth();
  const { theme } = useTheme();
  if (loading) return <Screen><Heading title={tr("Friends")} subtitle={tr("Find your travel people.")} /><EmptyState title={tr("Loading your account")} description={tr("Please wait a moment.")} /></Screen>;
  if (!configured || !session) return <Screen>
    <Heading title={tr("Friends")} subtitle={tr("Find your travel people.")} />
    <Card>
      <Text style={{ fontSize: 17, fontWeight: '600', color: theme.ink }}>{tr("Your next adventure starts with a hello.")}</Text>
      <Button label={tr("Open profile")} onPress={() => router.push('/profile')} />
    </Card>
    <EmptyState title={tr("Sign in to connect")} description={configured ? 'Create an account or sign in from Profile to find friends.' : 'Connect Supabase and sign in to enable friend requests.'} />
  </Screen>;
  return <FriendsList key={session.user.id} userId={session.user.id} />;
}

function FriendsList({ userId }: { userId: string }) {
  const {t:tr}=useLocale();
  const { theme } = useTheme();
  const styles = useAppStyles();
  const {refresh:refreshBadge}=useFriendRequestBadge();
  const [me, setMe] = useState<PublicProfile | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicProfile[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [working, setWorking] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const loadVersion = useRef(0);
  const searchVersion = useRef(0);
  const writeLock = useRef(false);

  const refresh = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    setError('');
    try {
      const data = await loadConnections(userId);
      if (loadVersion.current !== version) return;
      setMe(data.me);
      setConnections(data.connections);
      void refreshBadge();
    } catch (cause) {
      if (loadVersion.current === version) setError(errorText(cause));
    } finally {
      if (loadVersion.current === version) setLoading(false);
    }
  }, [userId,refreshBadge]);

  useFocusEffect(useCallback(() => {
    setResults(null);
    void refresh();
    return () => { loadVersion.current++; };
  }, [refresh]));

  async function search() {
    if (searching) return;
    const version = ++searchVersion.current;
    setSearching(true); setError(''); setResults(null);
    try {
      const people = await searchProfiles(query, userId);
      if (version === searchVersion.current) setResults(people);
    } catch (cause) {
      if (version === searchVersion.current) setError(errorText(cause));
    } finally {
      if (version === searchVersion.current) setSearching(false);
    }
  }

  async function act(task: () => Promise<void>, message: string) {
    if (writeLock.current) return;
    writeLock.current = true;
    setWorking(true); setConfirm(null); setError(''); setNotice('');
    try {
      await task();
      setNotice(message);
      await refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      writeLock.current = false;
      setWorking(false);
    }
  }

  const inbound = connections.filter(item => item.friendship.status === 'pending' && item.friendship.recipient_id === userId);
  const outbound = connections.filter(item => item.friendship.status === 'pending' && item.friendship.requester_id === userId);
  const accepted = connections.filter(item => item.friendship.status === 'accepted');
  const busy = working || loading;

  return <Screen>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1 }}><Heading title={tr("Friends")} subtitle={tr("Good trips begin with good company.")} /></View>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("Refresh friends")} disabled={busy} onPress={refresh} style={{ backgroundColor: theme.accentSoft, padding: 12, borderRadius: 19, opacity: busy ? .5 : 1 }}>
        <Feather name="refresh-cw" size={20} color={theme.accent} />
      </Pressable>
    </View>
    {error ? <Text accessibilityRole="alert" style={{ color: theme.danger, fontSize: 14 }}>{error}</Text> : null}
    {notice ? <Text accessibilityRole="alert" style={{ color: theme.accent, fontSize: 14, fontWeight: '600' }}>{notice}</Text> : null}
    {loading && <ActivityIndicator color={theme.accent} />}
    {!loading && me && !me.username ? <Card>
      <Text style={styles.cardTitle}>{tr("Choose your username first")}</Text>
      <Text style={styles.subtitle}>{tr("Your friends will use it to find you.")}</Text>
      <Button label={tr("Complete profile")} onPress={() => router.push('/profile')} />
    </Card> : null}
    <Card>
      <Text style={styles.cardTitle}>{tr("Find friends")}</Text>
      <TextInput accessibilityLabel={tr("Search username")} style={styles.input} autoCapitalize="none" autoCorrect={false}
        placeholder="@username" placeholderTextColor={theme.muted} value={query} maxLength={25}
        onChangeText={text => { searchVersion.current++; setQuery(text); setResults(null); setSearching(false); setError(''); }}
        onSubmitEditing={search} returnKeyType="search" />
      <Button label={searching ? 'Searching…' : tr("Search")} onPress={search} disabled={searching || query.trim().replace(/^@/, '').length < 2} />
      {results?.length === 0 ? <Text style={styles.subtitle}>{tr("No matching travelers found.")}</Text> : null}
      {results?.map(person => {
        const connected = connections.find(item => item.friendship.requester_id === person.id || item.friendship.recipient_id === person.id);
        const status = connected?.friendship.status === 'accepted' ? 'Friends' : connected ? 'Request pending' : null;
        return <View key={person.id} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: theme.border }}>
          <Person person={person} />
          {status ? <Text style={{ color: theme.muted, fontSize: 13, fontWeight: '600' }}>{status}</Text> : <SmallAction label={tr("Add friend")} primary disabled={busy || !me?.username} onPress={() => act(() => requestFriend(userId, person.id), 'Friend request sent.')} />}
        </View>;
      })}
    </Card>
    <Card>
      <Text style={styles.cardTitle}>{tr("Requests received (")}{inbound.length})</Text>
      {!inbound.length && <Text style={styles.subtitle}>{tr("No new requests.")}</Text>}
      {inbound.map(item => <View key={item.friendship.id} style={{ gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: theme.border }}>
        <Person person={item.person} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <SmallAction label={tr("Accept")} primary disabled={busy} onPress={() => act(() => acceptFriend(userId, item.friendship.id), 'You are now friends!')} />
          <SmallAction label={tr("Decline")} disabled={busy} onPress={() => act(() => removeConnection(item.friendship.id), 'Request declined.')} />
        </View>
      </View>)}
    </Card>
    <Card>
      <Text style={styles.cardTitle}>{tr("Your friends (")}{accepted.length})</Text>
      {!accepted.length && <Text style={styles.subtitle}>{tr("Once a request is accepted, your friend appears here.")}</Text>}
      {accepted.map(item => <View key={item.friendship.id} style={{ gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: theme.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Person person={item.person} />
          {item.person&&<SmallAction label={tr('Message')} disabled={busy} onPress={()=>router.push({pathname:'/chat/[userId]',params:{userId:item.person!.id}})}/>}
          {confirm !== item.friendship.id && <SmallAction label={tr("Remove")} destructive disabled={busy} onPress={() => setConfirm(item.friendship.id)} />}
        </View>
        {confirm === item.friendship.id && <View style={{ gap: 8 }}>
          <Text style={styles.subtitle}>{tr("Remove this friendship?")}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <SmallAction label={tr("Confirm remove")} destructive disabled={busy} onPress={() => act(() => removeConnection(item.friendship.id), 'Friend removed.')} />
            <SmallAction label={tr("Cancel")} disabled={busy} onPress={() => setConfirm(null)} />
          </View>
        </View>}
      </View>)}
    </Card>
    <Card>
      <Text style={styles.cardTitle}>{tr("Sent requests (")}{outbound.length})</Text>
      {!outbound.length && <Text style={styles.subtitle}>{tr("No pending requests sent.")}</Text>}
      {outbound.map(item => <View key={item.friendship.id} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: theme.border }}>
        <Person person={item.person} />
        <SmallAction label={tr("Cancel request")} disabled={busy} onPress={() => act(() => removeConnection(item.friendship.id), 'Request canceled.')} />
      </View>)}
    </Card>
  </Screen>;
}
