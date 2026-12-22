import Feather from '@expo/vector-icons/Feather';
import {router,useFocusEffect,useLocalSearchParams} from 'expo-router';
import {useCallback,useState} from 'react';
import {Linking,Pressable,Text,TextInput,View} from 'react-native';
import {useAuth} from '../../components/auth';
import {useTheme} from '../../components/theme';
import {useLocale} from '../../components/locale';
import {Button,Card,EmptyState,Heading,ResponsiveGrid,Screen,useAppStyles} from '../../components/ui';
import {loadItinerary,type ItineraryData} from '../../lib/itinerary';
import {uuidPattern} from '../../lib/collaboration';
import {snapshot,saveOffline,itineraryHtml,itineraryIcs} from '../../lib/travel-export';
import {printPdf,shareCalendar} from '../../lib/export-device';
import {currencies,getRate,getForecast,type ForecastDay} from '../../lib/travel-tools';
import {searchCities,type City} from '../../lib/trip-map';
import {message} from '../../lib/profiles';
export default function Tools(){
  const {t:tr}=useLocale();
  const {tripId}=useLocalSearchParams<{tripId:string}>(),{session}=useAuth();
  if(!session||typeof tripId!=='string'||!uuidPattern.test(tripId))return <Screen><EmptyState title={tr("Travel tools")} description={tr("Sign in and choose a trip.")}/><Button label={tr("Back to trips")} onPress={()=>router.navigate('/trips')}/></Screen>;
  return <ToolsContent key={session.user.id+':'+tripId} tripId={tripId} userId={session.user.id}/>;
}
function ToolsContent({tripId,userId}:{tripId:string;userId:string}){
  const {t:tr}=useLocale();
  const {theme}=useTheme(),styles=useAppStyles(),{t,locale}=useLocale();
  const [data,setData]=useState<ItineraryData|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const [amount,setAmount]=useState('100'),[from,setFrom]=useState('BRL'),[to,setTo]=useState('KRW'),[converted,setConverted]=useState<{amount:number;date:string;rate:number;to:string}|null>(null);
  const [query,setQuery]=useState(''),[cities,setCities]=useState<City[]>([]),[city,setCity]=useState<City|null>(null),[forecast,setForecast]=useState<ForecastDay[]>([]);
  useFocusEffect(useCallback(()=>{let active=true;setData(null);setLoading(true);setError('');void loadItinerary(tripId,userId).then(d=>{if(active){setData(d);setQuery(d?.trip.destination.split(',')[0]??'');}}).catch(c=>{if(active)setError(message(c));}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[tripId,userId]));
  async function act(fn:()=>Promise<void>){if(busy)return;setBusy(true);setError('');setNotice('');try{await fn();}catch(c){setError(message(c));}finally{setBusy(false);}}
  const picker=(value:string,select:(v:string)=>void)=><View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{currencies.map(c=><Pressable accessibilityRole="radio" accessibilityState={{checked:value===c}} key={c} disabled={busy} onPress={()=>{select(c);setConverted(null);}} style={{padding:9,minWidth:48,borderRadius:10,borderWidth:1,borderColor:c===value?theme.accent:theme.border,backgroundColor:c===value?theme.accentSoft:theme.background}}><Text style={styles.label}>{c}</Text></Pressable>)}</View>;
  return <Screen>
    <Button label={tr("Back to trips")} onPress={()=>router.navigate('/trips')}/>
    <Heading title={t('Travel tools')} subtitle={data?.trip.destination??t('Your next adventure.')}/>
    {error?<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>:null}
    {notice?<Text accessibilityRole="alert" style={{color:theme.accent}}>{notice}</Text>:null}
    {loading?<Text style={styles.subtitle}>{t('Loading your account')}</Text>:!data?<><EmptyState title={tr("Trip unavailable")} description={tr("Only approved travelers can access these tools.")}/><Button label={tr("Open offline itinerary")} onPress={()=>router.push('/offline')}/></>:<>
      <Card>
        <Text style={styles.cardTitle}>{t('Export & offline')}</Text>
        <Text style={styles.subtitle}>{t('Offline copies stay on this device, even if trip access is revoked. Only confirmed activities are exported.')}</Text>
        <ResponsiveGrid minItemWidth={180} maxColumns={3} gap={10}>
          <Button label={tr("PDF / Print")} disabled={busy} onPress={()=>act(()=>printPdf(itineraryHtml(snapshot(data),locale)))}/>
          <Button label={tr("Download calendar (.ics)")} disabled={busy||!data.items.some(i=>i.status==='confirmed'&&i.activity_date)} onPress={()=>act(()=>shareCalendar(itineraryIcs(snapshot(data))))}/>
          <Button label={tr("Save offline itinerary")} disabled={busy} onPress={()=>act(async()=>{await saveOffline(userId,snapshot(data));setNotice(t('Offline itinerary saved.'));})}/>
        </ResponsiveGrid>
        <Text style={styles.subtitle}>{t('Calendar includes dated confirmed activities only. Times are local to the destination; activities without dates are excluded.')}</Text>
        <Button label={tr("Open offline itinerary")} onPress={()=>router.push('/offline')}/>
      </Card>
      <ResponsiveGrid minItemWidth={330} maxColumns={2}>
      <Card>
        <Text style={styles.cardTitle}>{t('Currency converter')}</Text>
        <Text style={styles.label}>{t('Amount')}</Text><TextInput accessibilityLabel={t('Amount')} value={amount} onChangeText={v=>{setAmount(v);setConverted(null);}} keyboardType="decimal-pad" style={styles.input} editable={!busy} maxLength={18}/>
        <Text style={styles.label}>{t('From')}</Text>{picker(from,setFrom)}
        <Text style={styles.label}>{t('To')}</Text>{picker(to,setTo)}
        <Button label={tr("Convert")} disabled={busy||!amount.trim()} onPress={()=>act(async()=>{const n=Number(amount.replace(',','.'));if(!Number.isFinite(n)||n<0||n>1e12)throw new Error('Enter a valid amount.');const r=await getRate(from,to);setConverted({amount:n*r.rate,rate:r.rate,date:r.date,to});})}/>
        {converted&&<View style={{backgroundColor:theme.accentSoft,borderRadius:theme.radius,padding:15,gap:4}}><Text style={styles.cardTitle}>{new Intl.NumberFormat(locale,{style:'currency',currency:converted.to}).format(converted.amount)}</Text><Text style={styles.subtitle}>Frankfurter · {converted.date} · {converted.rate.toPrecision(6)}</Text></View>}
        <Text style={styles.subtitle}>{t('Reference rate, not a card or cash quote.')}</Text>
      </Card>
      <Card>
        <Text style={styles.cardTitle}>{t('Weather forecast')}</Text>
        <Text style={styles.subtitle}>{t('Forecast for the next 7 days, not for future travel dates.')}</Text>
        <TextInput accessibilityLabel={t('Search city')} value={query} onChangeText={setQuery} style={styles.input} maxLength={100} editable={!busy}/>
        <Button label={tr("Search city")} disabled={busy||query.trim().length<2} onPress={()=>act(async()=>{setForecast([]);setCity(null);setCities(await searchCities(query));})}/>
        {cities.map(c=><Pressable key={c.id} accessibilityRole="button" disabled={busy} onPress={()=>act(async()=>{setForecast([]);setCity(c);setForecast(await getForecast(c));})} style={{padding:10,borderBottomWidth:1,borderColor:theme.border}}><Text style={styles.label}>{c.name} · {c.region} {c.country}</Text></Pressable>)}
        {city&&<Text style={styles.label}>{city.name}, {city.country}</Text>}
        {forecast.map(day=><View key={day.date} style={{flexDirection:'row',gap:7,alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderColor:theme.border,paddingVertical:8}}><Feather name={day.rain>=50?'cloud-rain':'sun'} color={theme.accent} size={20}/><Text style={[styles.subtitle,{flex:1}]}>{new Date(day.date+'T12:00:00Z').toLocaleDateString(locale,{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})}</Text><Text style={styles.label}>{Math.round(day.min)}–{Math.round(day.max)}°C</Text><Text style={styles.subtitle}>{day.rain}%</Text></View>)}
        <Text style={styles.subtitle}>{t('Weather data by Open-Meteo')}</Text>
      </Card>
      </ResponsiveGrid>
      <Card>
        <Text style={styles.cardTitle}>{t('Travel search')}</Text>
        <Text style={styles.subtitle}>{t('External search only; prices and bookings are handled by the provider.')}</Text>
        <Button label={tr("Search flights")} onPress={()=>act(()=>Linking.openURL('https://www.google.com/travel/flights?q='+encodeURIComponent('flights to '+data.trip.destination)))}/>
        <Button label={tr("Search accommodation")} onPress={()=>router.push({pathname:'/stays/[tripId]',params:{tripId}})}/>
      </Card>
    </>}
  </Screen>;
}
