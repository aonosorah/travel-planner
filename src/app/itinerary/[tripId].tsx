import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../components/auth';
import { useTheme } from '../../components/theme';
import { Button, Card, EmptyState, Heading, Screen, useAppStyles } from '../../components/ui';
import { addActivity, confirmActivity, deleteActivity, editActivity, loadItinerary, type ActivityForm, type ItineraryData, type ItineraryItem } from '../../lib/itinerary';

const blank: ActivityForm = { title: '', activity_date: null, activity_time: null, place: null, notes: null };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function errorText(cause: unknown) {
  return cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : 'Unable to load or save the itinerary.';
}
function dateLabel(date: string | null) {
  if (!date) return 'Date to be decided';
  return new Date(date+'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}
function Action({ label, onPress, disabled = false, danger = false }: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  const { theme } = useTheme();
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({ pressed }) => ({
    paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20, borderColor: theme.border, borderWidth: 1,
    backgroundColor: theme.background, opacity: pressed || disabled ? .6 : 1,
  })}><Text style={{ color: danger ? theme.danger : theme.ink, fontSize: 13, fontWeight: '700' }}>{label}</Text></Pressable>;
}

export default function ItineraryRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const { session, loading } = useAuth();
  if (loading) return <Screen><EmptyState title="Loading your account" description="Please wait." /></Screen>;
  if (!session || typeof tripId !== 'string' || !uuid.test(tripId)) return <Screen>
    <EmptyState title="Itinerary unavailable" description="Sign in and open an itinerary from one of your trips." />
    <Button label="Back to trips" onPress={() => router.navigate('/trips')} />
  </Screen>;
  return <Itinerary key={session.user.id + ':' + tripId} tripId={tripId} userId={session.user.id} />;
}

function Itinerary({ tripId, userId }: { tripId: string; userId: string }) {
  const { theme } = useTheme();
  const styles = useAppStyles();
  const [data, setData] = useState<ItineraryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [form, setForm] = useState<ActivityForm>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const version = useRef(0);
  const locking = useRef(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const refresh = useCallback(async () => {
    const current = ++version.current;
    setLoading(true);
    try {
      const updated = await loadItinerary(tripId, userId);
      if (current === version.current) setData(updated);
    } catch (cause) {
      if (current === version.current) {
        setData(null);
        setError(errorText(cause));
      }
    } finally { if (current === version.current) setLoading(false); }
  }, [tripId,userId]);
  useFocusEffect(useCallback(() => {
    void refresh();
    return () => { version.current++; };
  }, [refresh]));

  async function act(task: () => Promise<void>, message: string, after?: () => void) {
    if (locking.current) return;
    locking.current = true;
    setWorking(true); setError(''); setNotice(''); setConfirm(null);
    try { await task(); after?.(); setNotice(message); await refresh(); }
    catch (cause) { setError(errorText(cause)); }
    finally { locking.current = false; setWorking(false); }
  }

  const busy = working || loading;
  function save() {
    if (!data || busy || !form.title.trim()) return;
    void act(() => editing ? editActivity(editing, tripId, form) : addActivity(tripId, userId, form, data.isOwner),
      editing ? 'Activity updated.' : data.isOwner ? 'Activity added.' : 'Suggestion sent to the organizer.',
      () => { setEditing(null); setForm(blank); });
  }
  const groups = new Map<string | null, ItineraryItem[]>();
  for (const item of data?.items ?? []) {
    const group = groups.get(item.activity_date) ?? [];
    group.push(item); groups.set(item.activity_date, group);
  }
  const describeAuthor = (id: string) => {
    if (id === userId) return 'You';
    const p = data?.people.get(id);
    return p?.display_name || (p?.username ? '@' + p.username : 'Traveler');
  };

  return <Screen scrollRef={scrollRef}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Action label="← Trips" onPress={() => router.navigate('/trips')} />
      <Action label="Refresh" disabled={busy} onPress={() => { setError(''); void refresh(); }} />
    </View>
    <Heading title={data?.trip.destination ?? 'Itinerary'} subtitle={data ? 'Your shared day-by-day travel plan.' : 'Only the organizer and accepted participants can access this itinerary.'} />
    {data && <Button label="View trip map" onPress={() => router.push({ pathname: '/trip-map/[tripId]', params: { tripId } })} />}
    {error ? <Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text> : null}
    {notice ? <Text accessibilityRole="alert" style={{ color: theme.accent, fontWeight: '600' }}>{notice}</Text> : null}
    {loading && <ActivityIndicator color={theme.accent} />}
    {!loading && !data && !error && <EmptyState title="Itinerary is private" description="You must be the organizer or an accepted participant." />}
    {data && <>
      <Card>
        <Text style={styles.cardTitle}>{editing ? 'Edit activity' : data.isOwner ? 'Add an activity' : 'Suggest an activity'}</Text>
        {!data.isOwner && <Text style={styles.subtitle}>Your suggestions become confirmed plans when the organizer approves them.</Text>}
        <Text style={styles.label}>Activity</Text>
        <TextInput accessibilityLabel="Activity" value={form.title} onChangeText={title => setForm(f => ({ ...f,title }))} maxLength={120} style={styles.input} placeholder="e.g. Visit Gyeongbokgung Palace" placeholderTextColor={theme.muted} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          <View style={{ flexGrow: 1, flexBasis: 140, gap: 6 }}>
            <Text style={styles.label}>Date (optional)</Text>
            <TextInput accessibilityLabel="Activity date" value={form.activity_date ?? ''} onChangeText={activity_date => setForm(f => ({ ...f,activity_date }))} maxLength={10} style={styles.input} placeholder="YYYY-MM-DD" placeholderTextColor={theme.muted} keyboardType="numbers-and-punctuation" />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 120, gap: 6 }}>
            <Text style={styles.label}>Time (optional)</Text>
            <TextInput accessibilityLabel="Activity time" value={form.activity_time ?? ''} onChangeText={activity_time => setForm(f => ({ ...f,activity_time }))} maxLength={5} style={styles.input} placeholder="HH:MM" placeholderTextColor={theme.muted} keyboardType="numbers-and-punctuation" />
          </View>
        </View>
        <Text style={styles.label}>Place (optional)</Text>
        <TextInput accessibilityLabel="Activity place" value={form.place ?? ''} onChangeText={place => setForm(f => ({ ...f,place }))} maxLength={180} style={styles.input} placeholder="Address or meeting point" placeholderTextColor={theme.muted} />
        <Text style={styles.label}>Notes (optional)</Text>
        <TextInput accessibilityLabel="Activity notes" value={form.notes ?? ''} onChangeText={notes => setForm(f => ({ ...f,notes }))} maxLength={1000} multiline style={[styles.input, { minHeight: 90, textAlignVertical: 'top' }]} placeholder="Tickets, details or ideas" placeholderTextColor={theme.muted} />
        <Button label={working ? 'Saving…' : editing ? 'Save changes' : data.isOwner ? 'Add activity' : 'Send suggestion'} onPress={save} disabled={busy || !form.title.trim()} />
        {editing !== null && <Action label="Cancel edit" disabled={working} onPress={() => { setEditing(null); setForm(blank); }} />}
      </Card>
      <Text style={styles.cardTitle}>Day by day</Text>
      {!groups.size && <EmptyState title="No activities yet" description="Add the first plan and build your itinerary together." />}
      {[...groups.entries()].map(([date, items]) => <View key={date ?? 'unscheduled'} style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 9, alignItems: 'center' }}>
          <Feather name="calendar" color={theme.accent} size={20} /><Text style={{ color: theme.ink, fontSize: 17, fontWeight: '700' }}>{dateLabel(date)}</Text>
        </View>
        {items.map(item => {
          const editable = data.isOwner || (item.author_id === userId && item.status === 'proposed');
          return <Card key={item.id}>
            <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 5 }}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.subtitle}>{item.activity_time?.slice(0,5) || 'Time TBD'} · {describeAuthor(item.author_id)}</Text>
              </View>
              <View style={{ backgroundColor: theme.accentSoft, borderRadius: 14, paddingHorizontal: 9, paddingVertical: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.accent }}>{item.status === 'confirmed' ? 'Confirmed' : 'Proposed'}</Text>
              </View>
            </View>
            {Boolean(item.place) && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Feather name="map-pin" size={17} color={theme.accent} /><Text style={[styles.subtitle, { flex: 1 }]}>{item.place}</Text></View>}
            {Boolean(item.notes) && <Text style={styles.subtitle}>{item.notes}</Text>}
            {editable && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {data.isOwner && item.status === 'proposed' && <Action label="Confirm activity" disabled={busy} onPress={() => act(() => confirmActivity(item.id, tripId), 'Activity confirmed.')} />}
              <Action label="Edit" disabled={busy} onPress={() => {
                setEditing(item.id);
                setForm({ title: item.title, activity_date: item.activity_date, activity_time: item.activity_time?.slice(0,5) ?? null, place: item.place, notes: item.notes });
                scrollRef.current?.scrollTo({ y: 0, animated: true });
              }} />
              {confirm !== item.id && <Action label="Remove" danger disabled={busy} onPress={() => setConfirm(item.id)} />}
            </View>}
            {confirm === item.id && editable && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Action label="Confirm remove" danger disabled={busy} onPress={() => act(() => deleteActivity(item.id, tripId), 'Activity removed.', () => { if (editing === item.id) { setEditing(null); setForm(blank); } })} />
              <Action label="Cancel" disabled={busy} onPress={() => setConfirm(null)} />
            </View>}
          </Card>;
        })}
      </View>)}
    </>}
  </Screen>;
}
