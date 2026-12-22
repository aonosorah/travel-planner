import { useLocale } from "./locale";
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button, Card, EmptyState, Heading, Screen, useAppStyles } from './ui';

import { useTheme } from './theme';

type Trip = { id: string; destination: string; month: string; openToFriends: boolean };
const storage = AsyncStorage;
const key = 'gachi:trip-drafts-v1';

export default function LocalTrips({ onBack }: { onBack?: () => void }) {
  const {t:tr}=useLocale();
  const { theme } = useTheme();
  const styles = useAppStyles();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [ready, setReady] = useState(false);
  const [destination, setDestination] = useState('');
  const [month, setMonth] = useState('');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    storage.getItem(key).then(value => {
      if (!active) return;
      if (value) setTrips(JSON.parse(value));
      setReady(true);
    }).catch(() => {
      if (active) setMessage('Unable to read saved trips. Please reload before editing.');
    });
    return () => { active = false; };
  }, []);

  async function persist(next: Trip[]) {
    setSaving(true);
    setMessage('');
    try {
      await storage.setItem(key, JSON.stringify(next));
      setTrips(next);
      return true;
    } catch {
      setMessage('Unable to save. Please try again.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function addTrip() {
    if (!ready || saving || !destination.trim()) return;
    const next = [{ id: Date.now().toString(), destination: destination.trim(), month: month.trim(), openToFriends: open }, ...trips];
    if (await persist(next)) {
      setDestination(''); setMonth(''); setOpen(false);
    }
  }

  return <Screen>
    <Heading title={tr("Local drafts")} subtitle={tr("Saved only on this device. These drafts are not attached to an account or shared with friends.")} />
    {onBack && <Button label={tr("Back to account trips")} onPress={onBack} />}
    <Card>
      <Text style={styles.cardTitle}>{tr("New trip idea")}</Text>
      <Text style={styles.label}>{tr("Destination")}</Text>
      <TextInput style={styles.input} value={destination} onChangeText={setDestination} placeholder={tr("e.g. Seoul, South Korea")} placeholderTextColor={theme.muted} maxLength={100} accessibilityLabel={tr("Destination")} />
      <Text style={styles.label}>{tr("When? (Optional)")}</Text>
      <TextInput style={styles.input} value={month} onChangeText={setMonth} placeholder={tr("e.g. April 2028")} placeholderTextColor={theme.muted} maxLength={60} accessibilityLabel={tr("Travel dates")} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ fontSize: 20, color: theme.accent }}>{open ? '☑' : '□'}</Text>
        <View style={{ flex: 1 }}><Text style={styles.label}>{tr("Open to friends")}</Text><Text style={styles.subtitle}>{tr("Just a preference for now. Nothing is shared yet.")}</Text></View>
      </Pressable>
      <Button label={saving ? 'Saving...' : tr("Save trip")} onPress={addTrip} disabled={!ready || !destination.trim() || saving} />
      {message ? <Text accessibilityRole="alert" style={{ color: theme.danger }}>{message}</Text> : null}
    </Card>
    <Text style={styles.cardTitle}>{tr("Saved ideas (")}{trips.length})</Text>
    {!trips.length && <EmptyState title={ready ? tr("No trips yet") : 'Loading saved trips'} description={ready ? 'Your saved destinations will appear here.' : 'Waiting for local storage.'} />}
    {trips.map(trip => <Card key={trip.id}>
      <Text style={styles.cardTitle}>{trip.destination}</Text>
      <Text style={styles.subtitle}>{trip.month || 'Dates not decided'} · {trip.openToFriends ? 'Open to friends (local draft)' : 'Private draft'}</Text>
      <Pressable accessibilityRole="button" disabled={saving} onPress={() => persist(trips.filter(item => item.id !== trip.id))}><Text style={{ color: theme.danger, fontWeight: '600' }}>{tr("Remove")}</Text></Pressable>
    </Card>)}
  </Screen>;
}
