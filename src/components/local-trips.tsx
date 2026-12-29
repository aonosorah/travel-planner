import { useLocale } from './locale';
import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button, Card, EmptyState, Heading, Screen, useAppStyles } from './ui';
import { useTheme } from './theme';

type Trip = { id: string; destination: string; month: string; openToFriends: boolean };
const storage = AsyncStorage;
const key = 'gachi:trip-drafts-v1';

// Legacy drafts are kept on the device for viewing/removal. New trips are
// created exclusively through the signed-in Supabase trip flow.
export default function LocalTrips({ onBack }: { onBack: () => void }) {
  const {t}=useLocale();
  const { theme } = useTheme();
  const styles = useAppStyles();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [ready, setReady] = useState(false);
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

  async function remove(id:string) {
    if(!ready||saving)return;
    setSaving(true);setMessage('');
    try {
      const next=trips.filter(trip=>trip.id!==id);
      await storage.setItem(key,JSON.stringify(next));
      setTrips(next);
    } catch {
      setMessage('Unable to save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return <Screen>
    <Heading title={t('Local drafts')} subtitle={t('Saved only on this device. These drafts are not attached to an account or shared with friends.')} />
    <Button label={t('Back to account trips')} onPress={onBack} />
    <Text style={styles.subtitle}>{t('New trips are saved to your account. These older drafts are kept here until you remove them.')}</Text>
    {message?<Text accessibilityRole="alert" style={{color:theme.danger}}>{t(message)}</Text>:null}
    <Text style={styles.cardTitle}>{t('Saved ideas (')}{trips.length})</Text>
    {!trips.length&&<EmptyState title={t(ready?'No trips yet':'Loading saved trips')} description={t(ready?'No legacy drafts on this device.':'Waiting for local storage.')} />}
    {trips.map(trip=><Card key={trip.id}>
      <Text style={styles.cardTitle}>{trip.destination}</Text>
      <Text style={styles.subtitle}>{trip.month||t('Dates not decided')} · {t(trip.openToFriends?'Open to friends (local draft)':'Private draft')}</Text>
      <Pressable accessibilityRole="button" disabled={saving} onPress={()=>void remove(trip.id)}><Text style={{color:theme.danger,fontWeight:'600'}}>{t('Remove')}</Text></Pressable>
    </Card>)}
  </Screen>;
}
