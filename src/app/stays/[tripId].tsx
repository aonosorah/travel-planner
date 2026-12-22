import { useLocale } from "../../components/locale";
import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../components/auth';
import { useTheme } from '../../components/theme';
import { Button, Card, EmptyState, Heading, Screen, useAppStyles } from '../../components/ui';
import { currencies, formatMoney, inputAmount } from '../../lib/budget';
import { loadStays, providers, removeStay, safeUrl, saveStay, voteStay, type Stay, type StayData, type StayForm } from '../../lib/stays';

const blank = (guests=1):StayForm => ({name:'',booking_url:'',area:'',notes:'',currency:'BRL',total:'',guests:String(guests)});
function Action({label,onPress,disabled=false,active=false,danger=false}:{label:string;onPress:()=>void;disabled?:boolean;active?:boolean;danger?:boolean}) {
  const {theme}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{disabled,selected:active}} disabled={disabled} onPress={onPress} style={({pressed})=>({borderRadius:20,borderColor:active?theme.accent:theme.border,borderWidth:1,backgroundColor:active?theme.accent:theme.background,paddingHorizontal:13,paddingVertical:10,opacity:disabled||pressed?0.6:1})}>
    <Text style={{color:active?theme.onAccent:danger?theme.danger:theme.ink,fontSize:13,fontWeight:'700'}}>{label}</Text>
  </Pressable>;
}
function message(cause:unknown) {
  return cause && typeof cause==='object' && 'message' in cause && typeof cause.message==='string'?cause.message:'Unable to load or save accommodations.';
}
export default function StaysRoute() {
  const {t:tr}=useLocale();
  const {tripId}=useLocalSearchParams<{tripId:string}>();
  const {session,loading}=useAuth();
  if(loading)return <Screen><EmptyState title={tr("Loading your account")} description={tr("Please wait.")} /></Screen>;
  if(!session||typeof tripId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tripId))return <Screen><EmptyState title={tr("Stays unavailable")} description={tr("Sign in and open a trip.")}/><Button label={tr("Back to trips")} onPress={()=>router.navigate('/trips')}/></Screen>;
  return <Stays key={session.user.id+':'+tripId} tripId={tripId} userId={session.user.id}/>;
}

function Stays({tripId,userId}:{tripId:string;userId:string}) {
  const {t:tr}=useLocale();
  const {theme}=useTheme();
  const styles=useAppStyles();
  const [data,setData]=useState<StayData|null>(null);
  const [loading,setLoading]=useState(true);
  const [working,setWorking]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [form,setForm]=useState<StayForm|null>(null);
  const [editing,setEditing]=useState<string|null>(null);
  const [confirm,setConfirm]=useState<string|null>(null);
  const generation=useRef(0),lock=useRef(false);
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const refresh=useCallback(async()=>{
    const current=++generation.current;setLoading(true);
    try{const next=await loadStays(tripId,userId);if(current===generation.current)setData(next);}
    catch(cause){if(current===generation.current){setData(null);setError(message(cause));}}
    finally{if(current===generation.current)setLoading(false);}
  },[tripId,userId]);
  useFocusEffect(useCallback(()=>{void refresh();return ()=>{generation.current++;};},[refresh]));
  const busy=loading||working;
  async function act(task:()=>Promise<void>,success:string,after?:()=>void) {
    if(lock.current)return;lock.current=true;setWorking(true);setError('');setNotice('');setConfirm(null);
    try{await task();after?.();setNotice(success);await refresh();}
    catch(cause){setError(message(cause));}
    finally{lock.current=false;setWorking(false);}
  }
  function open(value:string) {
    try { void Linking.openURL(safeUrl(value)).catch(cause=>setError(message(cause))); }
    catch(cause){setError(message(cause));}
  }
  const set=(key:keyof StayForm,value:string)=>setForm(f=>f?({...f,[key]:value}):f);
  function close(){setForm(null);setEditing(null);}
  function edit(item:Stay){
    setEditing(item.id);setForm({name:item.name,booking_url:item.booking_url,area:item.area,notes:item.notes,currency:item.currency,total:item.total_minor===null?'':inputAmount(item.total_minor,item.currency),guests:String(item.guests)});
    scroll.current?.scrollTo({y:0,animated:true});
  }
  const count=(id:string)=>data?.votes.filter(v=>v.stay_id===id).length??0;
  const sorted=[...(data?.stays??[])].sort((a,b)=>count(b.id)-count(a.id));
  return <Screen scrollRef={scroll}>
    <View style={{flexDirection:'row',justifyContent:'space-between',gap:8}}>
      <Action label={tr("← Trips")} onPress={()=>router.navigate('/trips')}/>
      <Action label={tr("Refresh")} disabled={busy} onPress={()=>{setError('');void refresh();}}/>
    </View>
    <Heading title={tr("Find your stay")} subtitle={data?data.trip.destination+(data.trip.travel_window?' · '+data.trip.travel_window:''):'Find and shortlist hotels together.'}/>
    {error!==''&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
    {notice!==''&&<Text accessibilityRole="alert" style={{color:theme.accent}}>{notice}</Text>}
    {loading&&<ActivityIndicator color={theme.accent}/>}
    {!loading&&!data&&!error&&<EmptyState title={tr("Stays are private")} description={tr("Only accepted participants can view the shortlist.")}/>}
    {data&&<>
      <Card>
        <View style={{flexDirection:'row',alignItems:'center',gap:10}}><Feather name="search" size={24} color={theme.accent}/><Text style={styles.cardTitle}>{tr("Explore hotels")}</Text></View>
        <Text style={styles.subtitle}>{tr("Search on a booking site, then bring your favorite hotel links back here. Prices and availability are checked on the provider site.")}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
          {providers.map(p=><Action key={p.name} label={p.name+' ↗'} onPress={()=>open(p.url)}/>)}
        </View>
        {!form&&<Button label={tr("+ Save a hotel option")} disabled={busy} onPress={()=>{setEditing(null);setForm(blank(data.participants));}}/>}
      </Card>
      {form&&<Card>
        <Text style={styles.cardTitle}>{editing?'Edit hotel':'Save a hotel option'}</Text>
        <Text style={styles.label}>{tr("Hotel name")}</Text>
        <TextInput accessibilityLabel={tr("Hotel name")} style={styles.input} value={form.name} maxLength={120} onChangeText={v=>set('name',v)} placeholder={tr("Hotel or guesthouse")} placeholderTextColor={theme.muted}/>
        <Text style={styles.label}>{tr("Hotel link (HTTPS)")}</Text>
        <TextInput accessibilityLabel={tr("Hotel link")} style={styles.input} value={form.booking_url} onChangeText={v=>set('booking_url',v)} maxLength={2048} autoCapitalize="none" keyboardType="url" placeholder="https://..." placeholderTextColor={theme.muted}/>
        <Text style={styles.label}>{tr("Neighborhood (optional)")}</Text>
        <TextInput accessibilityLabel={tr("Neighborhood")} style={styles.input} value={form.area} onChangeText={v=>set('area',v)} maxLength={120} placeholder={tr("e.g. Hongdae")} placeholderTextColor={theme.muted}/>
        <Text style={styles.label}>{tr("Currency")}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{currencies.map(c=><Action key={c} label={c} active={form.currency===c} onPress={()=>setForm(f=>f?{...f,currency:c}:f)}/>)}</View>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
          <View style={{flex:1,minWidth:160,gap:7}}><Text style={styles.label}>{tr("Total stay quote (optional)")}</Text><TextInput accessibilityLabel={tr("Total quote")} style={styles.input} value={form.total} onChangeText={v=>set('total',v)} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={theme.muted}/></View>
          <View style={{flex:1,minWidth:100,gap:7}}><Text style={styles.label}>{tr("Travelers covered")}</Text><TextInput accessibilityLabel={tr("Travelers covered")} style={styles.input} value={form.guests} onChangeText={v=>set('guests',v)} keyboardType="number-pad" maxLength={3}/></View>
        </View>
        <Text style={styles.subtitle}>{tr("Enter the full stay amount for all travelers covered, including any known fees. This is a manual quote, not a reservation.")}</Text>
        <Text style={styles.label}>{tr("Notes (optional)")}</Text>
        <TextInput accessibilityLabel={tr("Notes")} style={[styles.input,{minHeight:80,textAlignVertical:'top'}]} value={form.notes} onChangeText={v=>set('notes',v)} maxLength={1000} multiline placeholder={tr("Cancellation, breakfast, dates…")} placeholderTextColor={theme.muted}/>
        <Button label={working?tr("Saving…"):'Save option'} disabled={busy} onPress={()=>void act(()=>saveStay(tripId,userId,form,editing),'Hotel saved.',close)}/>
        <Action label={tr("Cancel")} disabled={working} onPress={close}/>
      </Card>}
      <Text style={styles.cardTitle}>{tr("Our shortlist ·")} {sorted.length}</Text>
      {!sorted.length&&<EmptyState title={tr("No saved hotels yet")} description={tr("Add your first hotel and see which options your friends like.")}/>}
      {sorted.map(item=>{
        const liked=data.votes.some(v=>v.stay_id===item.id&&v.user_id===userId);
        const editable=data.isOwner||item.author_id===userId;
        let host='External hotel site';try{host=new URL(safeUrl(item.booking_url)).hostname;}catch{}
        return <Card key={item.id}>
          <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
            <View style={{width:56,height:56,borderRadius:16,backgroundColor:theme.accentSoft,justifyContent:'center',alignItems:'center'}}><Feather name="home" size={27} color={theme.accent}/></View>
            <View style={{flex:1,gap:4}}><Text style={styles.cardTitle}>{item.name}</Text><Text style={styles.subtitle}>{item.area?item.area+' · ':''}{host}</Text></View>
          </View>
          {item.total_minor!==null?<View style={{backgroundColor:theme.accentSoft,borderRadius:14,padding:14,gap:5}}>
            <Text style={{fontSize:22,fontWeight:'700',color:theme.ink}}>{formatMoney(item.total_minor,item.currency)}</Text>
            <Text style={styles.subtitle}>{tr("Manual quote ·")} {item.guests} {tr("traveler")}{item.guests===1?'':'s'}</Text>
            <Text style={{color:theme.accent,fontWeight:'700'}}>≈ {formatMoney(Math.round(item.total_minor/item.guests),item.currency)} {tr("per traveler")}</Text>
          </View>:<Text style={styles.subtitle}>{tr("Price not entered")}</Text>}
          {!!item.notes&&<Text style={styles.subtitle}>{item.notes}</Text>}
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
            <Action label={liked?'♥ Liked · '+count(item.id):'♡ Like · '+count(item.id)} active={liked} disabled={busy} onPress={()=>void act(()=>voteStay(tripId,userId,item.id,liked),liked?'Vote removed.':'Vote saved.')}/>
            <Action label={tr("Visit hotel ↗")} onPress={()=>open(item.booking_url)}/>
            {editable&&<><Action label={tr("Edit")} disabled={busy} onPress={()=>edit(item)}/>{confirm===item.id?<><Action label={tr("Confirm remove")} danger disabled={busy} onPress={()=>void act(()=>removeStay(tripId,item.id),'Hotel removed.',()=>{if(editing===item.id)close();})}/><Action label={tr("Cancel")} onPress={()=>setConfirm(null)}/></>:<Action label={tr("Remove")} danger disabled={busy} onPress={()=>setConfirm(item.id)}/>}</>}
          </View>
        </Card>;
      })}
    </>}
  </Screen>;
}
