import {router,useFocusEffect} from 'expo-router';
import {useCallback,useState} from 'react';
import {Text,View} from 'react-native';
import {useAuth} from '../components/auth';
import {useLocale} from '../components/locale';
import {Button,Card,EmptyState,Heading,Screen,useAppStyles} from '../components/ui';
import {savedTrips,removeOffline,itineraryHtml,itineraryIcs,type OfflineTrip} from '../lib/travel-export';
import {printPdf,shareCalendar} from '../lib/export-device';
import {message} from '../lib/profiles';
import {useTheme} from '../components/theme';
export default function Offline(){
  const {t:tr}=useLocale();
  const {session}=useAuth(),{t,locale}=useLocale(),styles=useAppStyles(),{theme}=useTheme();
  if(!session)return <Screen><Heading title={t('Offline itinerary')} subtitle={t('Sign in to view your saved copies.')}/><Button label={tr("Profile")} onPress={()=>router.navigate('/profile')}/></Screen>;
  return <OfflineList key={session.user.id} userId={session.user.id} t={t} locale={locale} styles={styles} theme={theme}/>;
}
function OfflineList({userId,t,locale,styles,theme}:{userId:string;t:(s:string)=>string;locale:string;styles:ReturnType<typeof useAppStyles>;theme:ReturnType<typeof useTheme>['theme']}){
  const {t:tr}=useLocale();
  const [rows,setRows]=useState<OfflineTrip[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const refresh=useCallback(async()=>{try{setRows(await savedTrips(userId));}catch(c){setError(message(c));}},[userId]);
  useFocusEffect(useCallback(()=>{void refresh();},[refresh]));
  async function act(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn();await refresh();}catch(c){setError(message(c));}finally{setBusy(false);}}
  return <Screen><Heading title={t('Offline itinerary')} subtitle={t('Saved on this device')}/>
    <Button label={tr("Back to trips")} onPress={()=>router.navigate('/trips')}/>
    {error?<Text style={{color:theme.danger}}>{error}</Text>:null}
    {!rows.length&&<EmptyState title={t('No saved itineraries.')} description={t('Save a copy from Travel tools.')}/>}
    {rows.map(trip=><Card key={trip.id}>
      <Text style={styles.cardTitle}>{trip.destination}</Text>
      <Text style={styles.subtitle}>{t('Saved at')} {new Date(trip.savedAt).toLocaleString(locale)}</Text>
      {trip.items.map(i=><View key={i.id} style={{gap:4,borderTopWidth:1,borderColor:theme.border,paddingTop:10}}><Text style={styles.label}>{i.title}</Text><Text style={styles.subtitle}>{[i.date,i.time,i.place].filter(Boolean).join(' · ')}</Text></View>)}
      {!trip.items.length&&<Text style={styles.subtitle}>{t('No confirmed activities.')}</Text>}
      <Button label={tr("PDF / Print")} disabled={busy} onPress={()=>act(()=>printPdf(itineraryHtml(trip,locale)))}/>
      <Button label={tr("Download calendar (.ics)")} disabled={busy||!trip.items.some(i=>i.date)} onPress={()=>act(()=>shareCalendar(itineraryIcs(trip)))}/>
      <Button label={tr("Remove offline copy")} disabled={busy} onPress={()=>act(()=>removeOffline(userId,trip.id))}/>
    </Card>)}
  </Screen>;
}
