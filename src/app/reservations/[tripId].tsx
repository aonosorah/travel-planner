import { useLocale } from "../../components/locale";
import Feather from '@expo/vector-icons/Feather';
import { router,useFocusEffect,useLocalSearchParams } from 'expo-router';
import { useCallback,useRef,useState,type ComponentRef } from 'react';
import { ActivityIndicator,Pressable,ScrollView,Text,TextInput,View } from 'react-native';
import { useAuth } from '../../components/auth';
import { useTheme } from '../../components/theme';
import { Button,Card,EmptyState,Heading,Screen,useAppStyles } from '../../components/ui';
import { blankReservation,deleteReservation,kinds,loadReservations,reservationToForm,saveReservation,statuses,type Kind,type Reservation,type ReservationData,type ReservationForm,type Scope } from '../../lib/reservations';

const kindLabels:Record<Kind,string>={flight:'Flight',train:'Train',bus:'Bus',stay:'Accommodation',car:'Car rental',activity:'Activity',other:'Other'};
const icons={flight:'send',train:'navigation',bus:'truck',stay:'home',car:'key',activity:'map',other:'bookmark'} as const;
function Action({label,onPress,disabled=false,active=false,danger=false}:{label:string;onPress:()=>void;disabled?:boolean;active?:boolean;danger?:boolean}){
  const {theme}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{disabled,selected:active}} onPress={onPress} disabled={disabled} style={({pressed})=>({paddingHorizontal:13,paddingVertical:10,minHeight:44,justifyContent:'center',borderRadius:20,borderWidth:1,borderColor:active?theme.accent:theme.border,backgroundColor:active?theme.accent:theme.background,opacity:disabled||pressed?0.6:1})}><Text style={{fontSize:13,fontWeight:'700',color:active?theme.onAccent:danger?theme.danger:theme.ink}}>{label}</Text></Pressable>;
}
function message(cause:unknown){return cause&&typeof cause==='object'&&'message' in cause&&typeof cause.message==='string'?cause.message:'Unable to load or save reservations.';}
function dateText(date:string|null,time:string|null){
  if(!date)return 'Date TBD';
  const day=new Date(date+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  return time?day+' · '+time.slice(0,5):day;
}
function Field({label,value,onChange,placeholder,maxLength=180,multiline=false}:{label:string;value:string;onChange:(v:string)=>void;placeholder?:string;maxLength?:number;multiline?:boolean}){
  const styles=useAppStyles();const {theme}=useTheme();
  return <View style={{gap:7}}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} maxLength={maxLength} multiline={multiline} style={[styles.input,multiline&&{minHeight:85,textAlignVertical:'top'}]} placeholder={placeholder} placeholderTextColor={theme.muted}/></View>;
}
export default function ReservationsRoute(){
  const {t:tr}=useLocale();
  const {tripId}=useLocalSearchParams<{tripId:string}>();
  const {session,loading}=useAuth();
  if(loading)return <Screen><Heading title={tr("Reservations")} subtitle={tr("Loading your account…")}/></Screen>;
  if(!session||typeof tripId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tripId))return <Screen><EmptyState title={tr("Reservations unavailable")} description={tr("Sign in and open a trip.")}/><Button label={tr("Back to trips")} onPress={()=>router.navigate('/trips')}/></Screen>;
  return <Reservations key={session.user.id+':'+tripId} tripId={tripId} userId={session.user.id}/>;
}
function Reservations({tripId,userId}:{tripId:string;userId:string}){
  const {t:tr}=useLocale();
  const {theme}=useTheme();const styles=useAppStyles();
  const [data,setData]=useState<ReservationData|null>(null),[loading,setLoading]=useState(true),[working,setWorking]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const [scope,setScope]=useState<Scope>('personal'),[form,setForm]=useState<ReservationForm|null>(null),[editing,setEditing]=useState<string|null>(null),[confirm,setConfirm]=useState<string|null>(null),[reveal,setReveal]=useState<string|null>(null);
  const gen=useRef(0),lock=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const refresh=useCallback(async()=>{
    const current=++gen.current;setLoading(true);
    try{const next=await loadReservations(tripId,userId);if(current===gen.current)setData(next);}
    catch(cause){if(current===gen.current){setData(null);setError(message(cause));}}
    finally{if(current===gen.current)setLoading(false);}
  },[tripId,userId]);
  useFocusEffect(useCallback(()=>{void refresh();return()=>{gen.current++;setReveal(null);};},[refresh]));
  const busy=loading||working;
  async function act(task:()=>Promise<void>,success:string,after?:()=>void){
    if(lock.current)return;lock.current=true;setWorking(true);setError('');setNotice('');setConfirm(null);
    try{await task();after?.();setNotice(success);await refresh();}
    catch(cause){setError(message(cause));}
    finally{lock.current=false;setWorking(false);}
  }
  const items=data?.reservations.filter(r=>r.scope===scope)??[];
  function close(){setForm(null);setEditing(null);}
  function change(next:Scope){if(next===scope)return;setScope(next);close();setConfirm(null);setReveal(null);}
  function edit(item:Reservation){setEditing(item.id);setForm(reservationToForm(item));scroll.current?.scrollTo({y:0,animated:true});}
  const set=(key:keyof ReservationForm,value:string)=>setForm(f=>f?({...f,[key]:value}):f);
  const stay=form?.kind==='stay';
  return <Screen scrollRef={scroll}>
    <View style={{flexDirection:'row',justifyContent:'space-between',gap:8}}><Action label={tr("← Trips")} onPress={()=>router.navigate('/trips')}/><Action label={tr("Refresh")} disabled={busy} onPress={()=>{setError('');void refresh();}}/></View>
    <Heading title={tr("Tickets & reservations")} subtitle={data?data.trip.destination+(data.trip.travel_window?' · '+data.trip.travel_window:''):'Keep your bookings together.'}/>
    {error!==''&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
    {notice!==''&&<Text accessibilityRole="alert" style={{color:theme.accent}}>{notice}</Text>}
    {loading&&<ActivityIndicator color={theme.accent}/>}
    {!loading&&!data&&!error&&<EmptyState title={tr("Reservations are private")} description={tr("Only accepted trip participants can open this page.")}/>}
    {data&&<>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}><Action label={tr("My bookings")} active={scope==='personal'} disabled={working} onPress={()=>change('personal')}/><Action label={tr("Group bookings")} active={scope==='shared'} disabled={working} onPress={()=>change('shared')}/></View>
      <Card>
        <View style={{flexDirection:'row',gap:10,alignItems:'center'}}><Feather name={scope==='personal'?'lock':'users'} size={20} color={theme.accent}/><Text style={[styles.subtitle,{flex:1}]}>{scope==='personal'?'Only you can see these bookings and reservation codes.':'Share schedules with accepted participants. Keep confirmation codes, passenger names and private details in My bookings.'}</Text></View>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:18}}>{statuses.map(s=><View key={s} style={{minWidth:85,flex:1,gap:3}}><Text style={{color:theme.accent,fontSize:26,fontWeight:'700'}}>{items.filter(i=>i.status===s).length}</Text><Text style={styles.subtitle}>{s.charAt(0).toUpperCase()+s.slice(1)}</Text></View>)}</View>
        {!form&&<Button label={tr("+ Add reservation")} disabled={busy} onPress={()=>{setEditing(null);setForm(blankReservation);}}/>}
      </Card>
      {form&&<Card>
        <Text style={styles.cardTitle}>{editing?'Edit reservation':tr("Add reservation")}</Text>
        <Text style={styles.label}>{tr("Type")}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{kinds.map(kind=><Action key={kind} label={kindLabels[kind]} active={form.kind===kind} disabled={working} onPress={()=>set('kind',kind)}/>)}</View>
        <Field label={tr("Title")} value={form.title} onChange={v=>set('title',v)} placeholder={stay?tr("Hotel name"):'e.g. Flight to Seoul'} maxLength={150}/>
        <Field label={tr("Provider (optional)")} value={form.provider} onChange={v=>set('provider',v)} placeholder={tr("Airline, hotel or booking company")} maxLength={120}/>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
          <View style={{flex:1,minWidth:150}}><Field label={stay?'Address (optional)':'From / meeting point (optional)'} value={form.origin} onChange={v=>set('origin',v)} placeholder={stay?'Hotel address':'Airport or station'}/></View>
          <View style={{flex:1,minWidth:150}}><Field label={stay?'City (optional)':'To / destination (optional)'} value={form.destination} onChange={v=>set('destination',v)} placeholder={tr("Destination")}/></View>
        </View>
        {(['starts','ends'] as const).map(part=><View key={part} style={{gap:8}}>
          <Text style={styles.label}>{part==='starts'?(stay?'Check-in':'Departure / start'):(stay?'Check-out':'Arrival / end')}</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
            <View style={{flex:1,minWidth:145}}><Field label={tr("Date (optional)")} value={form[part+'_on' as 'starts_on'|'ends_on']} onChange={v=>set(part+'_on' as 'starts_on'|'ends_on',v)} maxLength={10} placeholder="YYYY-MM-DD"/></View>
            <View style={{flex:1,minWidth:100}}><Field label={tr("Local time (optional)")} value={form[part+'_at' as 'starts_at'|'ends_at']} onChange={v=>set(part+'_at' as 'starts_at'|'ends_at',v)} maxLength={5} placeholder="HH:MM"/></View>
          </View>
        </View>)}
        <Text style={styles.subtitle}>{tr("Use local time at each location, as shown on the ticket. Times are not automatically converted.")}</Text>
        <Text style={styles.label}>{tr("Reservation status")}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{statuses.map(status=><Action key={status} label={status.charAt(0).toUpperCase()+status.slice(1)} active={form.status===status} disabled={working} onPress={()=>set('status',status)}/>)}</View>
        {scope==='personal'&&<Field label={tr("Confirmation / booking reference (optional, private)")} value={form.confirmation_code} onChange={v=>set('confirmation_code',v)} maxLength={100}/>}
        <Field label={tr("Notes (optional)")} value={form.notes} onChange={v=>set('notes',v)} multiline maxLength={1000} placeholder={tr("Terminal, baggage, check-in instructions…")}/>
        <Text style={styles.subtitle}>{tr("Do not enter passport numbers, passwords or payment card details. This is a manual record; it does not create a reservation.")}</Text>
        <Button label={working?tr("Saving…"):'Save reservation'} disabled={busy||!form.title.trim()} onPress={()=>void act(()=>saveReservation(tripId,userId,scope,form,editing),'Reservation saved.',close)}/>
        <Action label={tr("Cancel")} disabled={working} onPress={close}/>
      </Card>}
      <Text style={styles.cardTitle}>{tr("Your travel wallet")}</Text>
      {!items.length&&<EmptyState title={tr("No reservations yet")} description={tr("Save confirmed tickets and future bookings here.")}/>}
      {items.map(item=>{
        const editable=item.author_id===userId||(scope==='shared'&&data.isOwner);
        const actualStay=item.kind==='stay';
        return <Card key={item.id}>
          <View style={{flexDirection:'row',gap:10,alignItems:'center'}}>
            <View style={{width:47,height:47,borderRadius:14,backgroundColor:theme.accentSoft,alignItems:'center',justifyContent:'center'}}><Feather name={icons[item.kind]} color={theme.accent} size={22}/></View>
            <View style={{flex:1,gap:4}}><Text style={styles.cardTitle}>{item.title}</Text><Text style={styles.subtitle}>{kindLabels[item.kind]}{item.provider?' · '+item.provider:''}</Text></View>
            <View style={{backgroundColor:theme.accentSoft,borderRadius:14,paddingVertical:7,paddingHorizontal:9}}><Text style={{color:theme.accent,fontWeight:'700',fontSize:12}}>{item.status.toUpperCase()}</Text></View>
          </View>
          <View style={{borderTopWidth:1,borderStyle:'dashed',borderTopColor:theme.border,paddingTop:13,flexDirection:'row',flexWrap:'wrap',gap:13}}>
            <View style={{flex:1,minWidth:135,gap:5}}><Text style={styles.label}>{actualStay?'Check-in':'Departure / start'}</Text>{Boolean(item.origin)&&<Text style={{color:theme.ink,fontWeight:'700',fontSize:16}}>{item.origin}</Text>}<Text style={styles.subtitle}>{dateText(item.starts_on,item.starts_at)}</Text></View>
            <View style={{flex:1,minWidth:135,gap:5}}><Text style={styles.label}>{actualStay?'Check-out':'Arrival / end'}</Text>{Boolean(item.destination)&&<Text style={{color:theme.ink,fontWeight:'700',fontSize:16}}>{item.destination}</Text>}<Text style={styles.subtitle}>{dateText(item.ends_on,item.ends_at)}</Text></View>
          </View>
          {Boolean(item.confirmation_code)&&scope==='personal'&&<View style={{backgroundColor:theme.accentSoft,borderRadius:12,padding:12,gap:8}}><Text style={styles.label}>{tr("Private booking reference")}</Text><Text selectable style={{fontSize:18,fontWeight:'700',color:theme.ink,letterSpacing:1}}>{reveal===item.id?item.confirmation_code:'••••••'}</Text><Action label={reveal===item.id?'Hide reference':'Show reference'} onPress={()=>setReveal(reveal===item.id?null:item.id)}/></View>}
          {Boolean(item.notes)&&<Text style={styles.subtitle}>{item.notes}</Text>}
          {editable&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>
            <Action label={tr("Edit")} disabled={busy} onPress={()=>edit(item)}/>
            {confirm===item.id?<><Action label={tr("Confirm removal")} danger disabled={busy} onPress={()=>void act(()=>deleteReservation(tripId,item.id),'Reservation removed.',()=>{if(editing===item.id)close();})}/><Action label={tr("Cancel")} onPress={()=>setConfirm(null)}/></>:<Action label={tr("Remove")} danger disabled={busy} onPress={()=>setConfirm(item.id)}/>}
          </View>}
        </Card>;
      })}
    </>}
  </Screen>;
}
