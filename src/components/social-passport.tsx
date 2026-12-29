import { useCallback,useMemo,useRef,useState } from 'react';
import { ActivityIndicator,Image,Pressable,Text,TextInput,View } from 'react-native';
import { router,useFocusEffect } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { supabase } from '../lib/supabase';
import { passportCountries } from '../lib/passport-countries';
import { useLocale } from './locale';
import { useTheme } from './theme';
import { Button,Card,ResponsiveGrid,useAppStyles } from './ui';
import { MapCanvas } from './map-canvas';
import {searchCities,type City,type MapPin} from '../lib/trip-map';
import type { CloudTrip } from '../lib/trips';

const sections=['trips','memories','wishlist','visited','stats'] as const;
type Section=typeof sections[number];
type Row={user_id:string;section:Section;shared:boolean;entries:string[]};
type Trip=Pick<CloudTrip,'id'|'destination'|'travel_window'|'starts_on'|'ends_on'|'open_to_friends'|'visibility'>;
type Photo={id:string;trip_id:string;object_path:string;caption:string|null;created_at:string;url?:string};
type Passport={rows:Row[];trips:Trip[];photos:Photo[];friends:number|null;matches:string[]};

const labels={
  header:['Travel passport','Passaporte de viagens'],
  intro:['Your travel story, shared on your terms.','Sua história de viagem, compartilhada do seu jeito.'],
  trips:['Travel plans','Planos de viagem'],
  memories:['Travel memories','Memórias de viagem'],
  wishlist:['Destination wishlist','Lista de destinos dos sonhos'],
  visited:['Countries & territories visited','Países e territórios visitados'],
  stats:['Passport statistics','Estatísticas do passaporte'],
  tripCount:['Visible trips','Viagens visíveis'],
  countryCount:['Visible countries','Países visíveis'],
  friendCount:['Friends','Amigos'],
  private:['Only me','Somente eu'],
  friends:['Accepted friends','Amigos aceitos'],
  share:['Share with friends','Compartilhar com amigos'],
  hide:['Make private','Tornar privado'],
  note:['Each section is private until you share it. Trip and album permissions still apply.','Cada seção é privada até você compartilhá-la. As permissões das viagens e álbuns continuam valendo.'],
  empty:['Nothing shared here yet.','Nada compartilhado aqui ainda.'],
  noTrips:['No visible travel plans yet.','Nenhum plano de viagem visível ainda.'],
  noPhotos:['No photos from albums you can access yet.','Nenhuma foto de álbuns aos quais você tem acesso.'],
  noWish:['No destinations saved yet.','Nenhum destino salvo ainda.'],
  noVisited:['No countries marked yet.','Nenhum país marcado ainda.'],
  accepting:['Open to travel together','Aceitando companhias'],
  past:['Past trip','Viagem passada'],
  dates:['Dates not decided','Datas indefinidas'],
  openTrips:['Open trips','Abrir viagens'],
  openAlbum:['Open album','Abrir álbum'],
  add:['Add destination','Adicionar destino'],
  search:['Search country or territory','Buscar país ou território'],
  remove:['Remove','Remover'],
  map:['Show map','Mostrar mapa'],
  hideMap:['Hide map','Ocultar mapa'],
  attribution:['Approximate country points · world-countries / ODbL','Pontos aproximados dos países · world-countries / ODbL'],
  unavailable:['Passport unavailable. Please try again later.','Passaporte indisponível. Tente novamente mais tarde.'],
  setup:['Passport sharing is being prepared. Your existing profile is unaffected.','O compartilhamento do passaporte está sendo preparado. Seu perfil atual continua funcionando.'],
  saved:['Passport updated.','Passaporte atualizado.'],
  refresh:['Refresh passport','Atualizar passaporte'],
} as const;
type Label=keyof typeof labels;
function client(){if(!supabase)throw new Error('Supabase unavailable');return supabase;}
const noPick=()=>{};
const unique=(items:string[])=>[...new Set(items)];
function emptyRow(user_id:string,section:Section):Row{return {user_id,section,shared:false,entries:[]};}

async function loadPassport(target:string,self:string):Promise<Passport>{
  const db=client();
  const result=await db.from('profile_passport_sections').select('user_id,section,shared,entries').eq('user_id',target);
  if(result.error)throw result.error;
  const rows=(result.data??[]) as Row[];
  const allowed=(name:Section)=>target===self||rows.some(r=>r.section===name&&r.shared);
  const data:Passport={rows,trips:[],photos:[],friends:null,matches:[]};
  if(target!==self&&allowed('wishlist')){
    const mine=await db.from('profile_passport_sections').select('entries').eq('user_id',self).eq('section','wishlist').maybeSingle();
    if(!mine.error){
      const normalize=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().trim();
      const myEntries=new Set(((mine.data?.entries??[]) as string[]).map(normalize));
      data.matches=unique((rows.find(r=>r.section==='wishlist')?.entries??[]).filter(v=>myEntries.has(normalize(v))));
    }
  }
  if(allowed('trips')){
    let query=db.from('trips').select('id,destination,travel_window,starts_on,ends_on,open_to_friends,visibility').eq('owner_id',target);
    // A profile never advertises someone else's private/invite-only trip.
    if(target!==self)query=query.eq('visibility','friends');
    const r=await query.order('created_at',{ascending:false}).limit(30);
    if(r.error)throw r.error;
    data.trips=(r.data??[]) as Trip[];
  }
  if(allowed('memories')){
    // The existing metadata AND storage policies require trip participation.
    // Do not broaden them merely because a profile section is shared.
    const r=await db.from('trip_memories').select('id,trip_id,object_path,caption,created_at').eq('author_id',target).order('created_at',{ascending:false}).limit(9);
    if(r.error)throw r.error;
    const photos=(r.data??[]) as Photo[];
    if(photos.length){
      const signed=await db.storage.from('gachi-trip-memories').createSignedUrls(photos.map(p=>p.object_path),300);
      if(!signed.error){
        const urls=new Map((signed.data??[]).filter(p=>p.signedUrl&&!p.error).map(p=>[p.path,p.signedUrl]));
        data.photos=photos.flatMap(p=>{const url=urls.get(p.object_path);return url?[{...p,url}]:[];});
      }
    }
  }
  if(allowed('stats')){
    const r=await db.rpc('passport_friend_count',{target});
    if(r.error)throw r.error;
    data.friends=typeof r.data==='number'?r.data:null;
  }
  return data;
}

function SmallAction({label,onPress,danger=false,busy=false}:{label:string;onPress:()=>void;danger?:boolean;busy?:boolean}){
  const {theme}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} style={{padding:10,minHeight:44,justifyContent:'center',borderWidth:1,borderColor:theme.border,borderRadius:14,opacity:busy ? .55 : 1}}><Text style={{color:danger?theme.danger:theme.accent,fontWeight:'700'}}>{label}</Text></Pressable>;
}
function SectionHeading({section,owner,shared,busy,onToggle}:{section:Section;owner:boolean;shared:boolean;busy:boolean;onToggle:()=>void}){
  const {locale}=useLocale();const {theme}=useTheme();const styles=useAppStyles();
  const t=(k:Label)=>labels[k][locale==='pt-BR'?1:0];
  return <View style={{gap:7}}>
    <Text style={styles.cardTitle}>{t(section)}</Text>
    {owner&&<View style={{flexDirection:'row',gap:8,alignItems:'center',flexWrap:'wrap'}}>
      <Feather name={shared?'users':'lock'} color={theme.accent} size={15}/><Text style={styles.subtitle}>{t(shared?'friends':'private')}</Text>
      <SmallAction label={t(shared?'hide':'share')} onPress={onToggle} busy={busy}/>
    </View>}
  </View>;
}

export function SocialPassport({target,self}:{target:string;self:string}){
  const {locale,t:tr}=useLocale();
  const {theme}=useTheme();
  const styles=useAppStyles();
  const owner=target===self;
  const t=(k:Label)=>labels[k][locale==='pt-BR'?1:0];
  const [data,setData]=useState<Passport|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState<Label|null>(null),[notice,setNotice]=useState(false);
  const [wish,setWish]=useState(''),[search,setSearch]=useState(''),[showMap,setShowMap]=useState(false);
  const [dreamMap,setDreamMap]=useState(false),[dreamPins,setDreamPins]=useState<(MapPin&{label:string})[]>([]),[dreamChoices,setDreamChoices]=useState<City[]>([]),[dreamQuery,setDreamQuery]=useState(''),[dreamError,setDreamError]=useState(''),[dreamBusy,setDreamBusy]=useState(false);
  const generation=useRef(0),lock=useRef(false);
  const refresh=useCallback(async()=>{
    const v=++generation.current;setLoading(true);setError(null);setData(null);
    try{const next=await loadPassport(target,self);if(v===generation.current)setData(next);}
    catch(cause){if(v===generation.current){const code=(cause as {code?:string})?.code;setError(code==='PGRST205'||code==='42P01'||code==='PGRST202'?'setup':'unavailable');}}
    finally{if(v===generation.current)setLoading(false);}
  },[target,self]);
  useFocusEffect(useCallback(()=>{void refresh();return()=>{generation.current++;};},[refresh]));
  const row=(section:Section)=>data?.rows.find(r=>r.section===section)??emptyRow(target,section);
  const visible=(section:Section)=>owner||row(section).shared;
  const countryNames=useMemo(()=>{
    let names:Intl.DisplayNames|undefined;
    try{names=new Intl.DisplayNames([locale],{type:'region'});}catch{}
    return passportCountries.map(([code,name,lat,lon])=>({code,name:names?.of(code)||name,lat,lon}));
  },[locale]);
  const selected=unique(row('visited').entries).map(code=>countryNames.find(c=>c.code===code)).filter(c=>c!==undefined);
  const pins=selected.filter(c=>Math.abs(c.lat)<=85.05112878&&Math.abs(c.lon)<=180).map((c,i)=>({lat:c.lat,lon:c.lon,index:i+1}));
  const results=search.trim().length>=2?countryNames.filter(c=>!selected.some(s=>s.code===c.code)&&c.name.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim())).slice(0,8):[];
  async function save(section:Section,patch:Partial<Pick<Row,'shared'|'entries'>>){
    if(!owner||lock.current||!data)return;
    lock.current=true;setBusy(true);setError(null);setNotice(false);
    const next={...row(section),...patch};
    try{
      const r=await client().from('profile_passport_sections').upsert(next,{onConflict:'user_id,section'});
      if(r.error)throw r.error;
      setData(old=>old?{...old,rows:[...old.rows.filter(r=>r.section!==section),next]}:old);
      setNotice(true);
    }catch{setError('unavailable');}
    finally{lock.current=false;setBusy(false);}
  }
  async function locateWish(item:string){
    setDreamQuery(item);setDreamChoices([]);setDreamError('');setDreamBusy(true);
    const country=countryNames.find(c=>c.name.toLowerCase()===item.toLowerCase()||c.code===item.toUpperCase());
    try{if(country){setDreamPins(prev=>[...prev.filter(p=>p.label!==item),{lat:country.lat,lon:country.lon,index:prev.length+1,label:item}]);}
      else {const cities=await searchCities(item.split(',')[0]);setDreamChoices(cities);if(!cities.length)setDreamError(tr('No matching cities.'));}}
    catch{setDreamError(tr('City search unavailable.'));}finally{setDreamBusy(false);}
  }
  if(loading)return <Card><Text style={styles.cardTitle}>{t('header')}</Text><ActivityIndicator color={theme.accent}/></Card>;
  if(!data)return owner?<Card><Text style={styles.cardTitle}>{t('header')}</Text><Text style={styles.subtitle}>{t(error??'setup')}</Text><Button label={t('refresh')} onPress={()=>void refresh()}/></Card>:null;
  const today=new Date().toISOString().slice(0,10);
  return <View style={{gap:14}}>
    <Card>
      <View style={{flexDirection:'row',alignItems:'center',gap:10}}><Feather name="compass" size={25} color={theme.accent}/><Text style={styles.cardTitle}>{t('header')}</Text></View>
      <Text style={styles.subtitle}>{t('intro')}</Text>
      {owner&&<Text style={styles.subtitle}>{t('note')}</Text>}
      {visible('stats')&&<><SectionHeading section="stats" owner={owner} shared={row('stats').shared} busy={busy} onToggle={()=>void save('stats',{shared:!row('stats').shared})}/><View style={{flexDirection:'row',flexWrap:'wrap',gap:15}}>
        {visible('visited')&&<View style={{flex:1,minWidth:82}}><Text style={{fontSize:26,color:theme.accent,fontWeight:'700'}}>{selected.length}</Text><Text style={styles.subtitle}>{t('countryCount')}</Text></View>}
        {visible('trips')&&<View style={{flex:1,minWidth:82}}><Text style={{fontSize:26,color:theme.accent,fontWeight:'700'}}>{data.trips.length}</Text><Text style={styles.subtitle}>{t('tripCount')}</Text></View>}
        {data.friends!==null&&<View style={{flex:1,minWidth:82}}><Text style={{fontSize:26,color:theme.accent,fontWeight:'700'}}>{data.friends}</Text><Text style={styles.subtitle}>{t('friendCount')}</Text></View>}
      </View></>}
      {visible('stats')&&visible('visited')&&<View style={{gap:8}}><Text style={styles.label}>{tr('Passport achievements')}</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:9}}>{[{label:'First stamp',target:1},{label:'Explorer',target:5},{label:'Globetrotter',target:10},{label:'World wanderer',target:25}].map(a=><View key={a.label} style={{minWidth:110,padding:12,borderRadius:14,backgroundColor:theme.accentSoft,opacity:selected.length>=a.target?1:.55,gap:3}}><Feather name={selected.length>=a.target?'award':'lock'} size={24} color={theme.accent}/><Text style={styles.label}>{tr(a.label)}</Text><Text style={styles.subtitle}>{Math.min(selected.length,a.target)}/{a.target}</Text></View>)}</View></View>}
      {!owner&&!sections.some(visible)&&<Text style={styles.subtitle}>{t('empty')}</Text>}
      {error&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{t(error)}</Text>}
      {notice&&<Text accessibilityRole="alert" style={{color:theme.accent}}>{t('saved')}</Text>}
    </Card>
    {visible('trips')&&<Card><SectionHeading section="trips" owner={owner} shared={row('trips').shared} busy={busy} onToggle={()=>void save('trips',{shared:!row('trips').shared})}/>
      {!data.trips.length&&<Text style={styles.subtitle}>{t('noTrips')}</Text>}
      {data.trips.map(trip=><View key={trip.id} style={{backgroundColor:theme.accentSoft,borderRadius:theme.radius,padding:14,gap:5}}>
        <Text style={styles.label}>{trip.destination}</Text><Text style={styles.subtitle}>{trip.travel_window||trip.starts_on||t('dates')}</Text>
        {trip.ends_on&&trip.ends_on<today?<Text style={styles.subtitle}>{t('past')}</Text>:trip.open_to_friends&&<Text style={{color:theme.accent,fontWeight:'700'}}>{t('accepting')}</Text>}
      </View>)}
      {data.trips.length>0&&<Button label={t('openTrips')} onPress={()=>router.navigate('/trips')}/>}
    </Card>}
    {visible('memories')&&<Card><SectionHeading section="memories" owner={owner} shared={row('memories').shared} busy={busy} onToggle={()=>void save('memories',{shared:!row('memories').shared})}/>
      <Text style={styles.label}>{tr('Memory timeline')}</Text>
      {!data.photos.length&&<Text style={styles.subtitle}>{t('noPhotos')}</Text>}
      <ResponsiveGrid minItemWidth={135} maxColumns={3} gap={8}>
        {data.photos.map(photo=><Pressable accessibilityRole="button" accessibilityLabel={t('openAlbum')} key={photo.id} onPress={()=>router.push({pathname:'/album/[tripId]',params:{tripId:photo.trip_id}})} style={{gap:4}}>
          <Image source={{uri:photo.url}} accessibilityLabel={photo.caption??t('memories')} resizeMode="cover" style={{aspectRatio:1,width:'100%',borderRadius:12,backgroundColor:theme.accentSoft}}/>
          {photo.caption&&<Text style={styles.subtitle} numberOfLines={2}>{photo.caption}</Text>}
          {photo.created_at&&<Text style={styles.subtitle}>{new Date(photo.created_at).toLocaleDateString(locale,{dateStyle:'medium'})}</Text>}
        </Pressable>)}
      </ResponsiveGrid>
    </Card>}
    {visible('wishlist')&&<Card><SectionHeading section="wishlist" owner={owner} shared={row('wishlist').shared} busy={busy} onToggle={()=>void save('wishlist',{shared:!row('wishlist').shared})}/>
      {data.matches.length>0&&<View style={{backgroundColor:theme.accentSoft,padding:15,borderRadius:14,gap:7}}><Feather name="heart" color={theme.accent} size={24}/><Text style={styles.cardTitle}>Travel Match!</Text><Text style={styles.subtitle}>{tr('Destinations you both want to visit')}</Text>{data.matches.map(x=><Text key={x} style={styles.label}>{x}</Text>)}<Button label={tr('Plan a trip')} onPress={()=>router.navigate('/trips')}/></View>}
      {!row('wishlist').entries.length&&<Text style={styles.subtitle}>{t('noWish')}</Text>}
      {unique(row('wishlist').entries).map(item=><View key={item} style={{flexDirection:'row',alignItems:'center',gap:8}}><Feather name="heart" color={theme.accent} size={18}/><Text style={[styles.label,{flex:1}]}>{item}</Text>{owner&&<SmallAction label={t('remove')+' '+item} onPress={()=>void save('wishlist',{entries:row('wishlist').entries.filter(x=>x!==item)})} danger busy={busy}/>}</View>)}
      {owner&&row('wishlist').entries.length<50&&<><TextInput accessibilityLabel={t('add')} value={wish} onChangeText={setWish} style={styles.input} maxLength={100} editable={!busy} placeholder={t('add')} placeholderTextColor={theme.muted}/><Button label={t('add')} disabled={busy||!wish.trim()||row('wishlist').entries.includes(wish.trim())} onPress={()=>{const item=wish.trim();if(item){void save('wishlist',{entries:[...row('wishlist').entries,item]});setWish('');}}}/></>}
      {row('wishlist').entries.length>0&&<><Button label={tr(dreamMap?'Hide dream map':'Show dream map')} onPress={()=>setDreamMap(v=>!v)}/>{dreamMap&&<View style={{gap:9}}>
        <Text style={styles.subtitle}>{tr('Choose a saved destination to locate it on the map.')}</Text>
        {unique(row('wishlist').entries).map(item=><SmallAction key={item} label={tr('Locate')+' '+item} onPress={()=>void locateWish(item)} busy={dreamBusy}/>)}
        {dreamError!==''&&<Text style={{color:theme.danger}}>{dreamError}</Text>}
        {dreamChoices.map(c=><SmallAction key={c.id} label={c.name+' · '+c.region+' '+c.country} onPress={()=>{setDreamPins(prev=>[...prev.filter(p=>p.label!==dreamQuery),{lat:c.lat,lon:c.lon,index:prev.length+1,label:dreamQuery}]);setDreamChoices([]);}}/>)}
        <MapCanvas pins={dreamPins.filter(p=>row('wishlist').entries.includes(p.label)&&Math.abs(p.lat)<=85.05).map((p,i)=>({...p,index:i+1}))} center={null} readOnly onPick={noPick}/>
        {dreamPins.filter(p=>row('wishlist').entries.includes(p.label)&&Math.abs(p.lat)<=85.05).map((p,i)=><Text key={p.label} style={styles.subtitle}>{i+1}. {p.label}</Text>)}
      </View>}</>}
    </Card>}
    {visible('visited')&&<Card><SectionHeading section="visited" owner={owner} shared={row('visited').shared} busy={busy} onToggle={()=>void save('visited',{shared:!row('visited').shared})}/>
      {!selected.length&&<Text style={styles.subtitle}>{t('noVisited')}</Text>}
      {selected.map(c=><View key={c.code} style={{flexDirection:'row',alignItems:'center',gap:8}}><View style={{borderWidth:1,borderColor:theme.accent,borderRadius:8,padding:7,backgroundColor:theme.accentSoft}}><Text style={{fontWeight:'800',color:theme.accent}}>{c.code}</Text></View><Text style={[styles.label,{flex:1}]}>{c.name}</Text>{owner&&<SmallAction label={t('remove')+' '+c.name} onPress={()=>void save('visited',{entries:row('visited').entries.filter(x=>x!==c.code)})} danger busy={busy}/>}</View>)}
      {owner&&<><TextInput accessibilityLabel={t('search')} value={search} onChangeText={setSearch} maxLength={80} style={styles.input} placeholder={t('search')} placeholderTextColor={theme.muted} editable={!busy}/>{results.map(c=><View key={c.code}><SmallAction label={'+ '+c.name} busy={busy} onPress={()=>{void save('visited',{entries:unique([...row('visited').entries,c.code])});setSearch('');}}/></View>)}</>}
      {pins.length>0&&<><Button label={t(showMap?'hideMap':'map')} onPress={()=>setShowMap(v=>!v)}/>{showMap&&<><MapCanvas pins={pins} center={null} onPick={noPick} readOnly/><Text style={styles.subtitle}>{pins.map((p,i)=>i+1+'. '+selected.find(c=>c.lat===p.lat&&c.lon===p.lon)?.name).join(' · ')}</Text><Text style={styles.subtitle}>{t('attribution')}</Text></>}</>}
    </Card>}
  </View>;
}
