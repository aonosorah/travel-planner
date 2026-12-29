import { useLocale } from "../../components/locale";
import Feather from '@expo/vector-icons/Feather';
import { router,useFocusEffect,useLocalSearchParams } from 'expo-router';
import { useCallback,useMemo,useRef,useState,type ComponentRef } from 'react';
import { ActivityIndicator,Linking,Pressable,ScrollView,Text,TextInput,View } from 'react-native';
import { useAuth } from '../../components/auth';
import { MapCanvas } from '../../components/map-canvas';
import { useTheme } from '../../components/theme';
import { Button,Card,EmptyState,Heading,Screen,useAppStyles } from '../../components/ui';
import { loadTripMap,parsePoint,savePin,searchCities,type City,type Point,type TripMapData } from '../../lib/trip-map';

function Action({label,onPress,disabled=false,active=false}:{label:string;onPress:()=>void;disabled?:boolean;active?:boolean}){
  const {theme}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{disabled,selected:active}} onPress={onPress} disabled={disabled} style={({pressed})=>({paddingHorizontal:13,paddingVertical:10,minHeight:44,justifyContent:'center',borderRadius:20,borderWidth:1,borderColor:active?theme.accent:theme.border,backgroundColor:active?theme.accent:theme.background,opacity:disabled||pressed?0.6:1})}><Text style={{fontSize:13,fontWeight:'700',color:active?theme.onAccent:theme.ink}}>{label}</Text></Pressable>;
}
function message(cause:unknown){return cause&&typeof cause==='object'&&'message' in cause&&typeof cause.message==='string'?cause.message:'Unable to load or save the map.';}
export default function TripMapRoute(){
  const {t:tr}=useLocale();
  const {tripId}=useLocalSearchParams<{tripId:string}>();
  const {session,loading}=useAuth();
  if(loading)return <Screen><Heading title={tr("Trip map")} subtitle={tr("Loading your account…")}/></Screen>;
  if(!session||typeof tripId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tripId))return <Screen><EmptyState title={tr("Map unavailable")} description={tr("Sign in and open a trip.")}/><Button label={tr("Back to trips")} onPress={()=>router.navigate('/trips')}/></Screen>;
  return <TripMap key={session.user.id+':'+tripId} tripId={tripId} userId={session.user.id}/>;
}
function TripMap({tripId,userId}:{tripId:string;userId:string}){
  const {t:tr}=useLocale();
  const {theme}=useTheme();const styles=useAppStyles();
  const [data,setData]=useState<TripMapData|null>(null),[loading,setLoading]=useState(true),[working,setWorking]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const [query,setQuery]=useState(''),[cities,setCities]=useState<City[]>([]),[searching,setSearching]=useState(false);
  const [center,setCenter]=useState<Point|null>(null),[selected,setSelected]=useState<string|null>(null),[lat,setLat]=useState(''),[lon,setLon]=useState('');
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const [mapVersion,setMapVersion]=useState(0);
  const gen=useRef(0),lock=useRef(false),searchLock=useRef(false);
  const refresh=useCallback(async()=>{
    const current=++gen.current;setLoading(true);
    try{const next=await loadTripMap(tripId,userId);if(current===gen.current){setData(next);setQuery(q=>q||next?.trip.destination||'');}}
    catch(cause){if(current===gen.current){setData(null);setError(message(cause));}}
    finally{if(current===gen.current)setLoading(false);}
  },[tripId,userId]);
  useFocusEffect(useCallback(()=>{void refresh();return()=>{gen.current++;};},[refresh]));
  const pins=useMemo(()=>data?.items.flatMap((item,index)=>item.latitude!==null&&item.longitude!==null?[{lat:item.latitude,lon:item.longitude,index:index+1}]:[])??[],[data]);
  const busy=loading||working;
  const current=data?.items.find(i=>i.id===selected);
  const editable=!!current&&(data?.isOwner===true||(current.author_id===userId&&current.status==='proposed'));
  const onPick=useCallback((p:Point)=>{setLat(p.lat.toFixed(6));setLon(p.lon.toFixed(6));},[]);
  async function search(){
    if(searchLock.current)return;searchLock.current=true;setSearching(true);setError('');setCities([]);
    try{const result=await searchCities(query);setCities(result);if(!result.length)setNotice('No cities found. Try a shorter city name or pan the map manually.');else setNotice('');}
    catch(cause){setError(message(cause));}
    finally{setSearching(false);searchLock.current=false;}
  }
  async function store(point:Point|null){
    if(!current||!editable||lock.current)return;
    lock.current=true;setWorking(true);setError('');setNotice('');
    try{await savePin(tripId,current.id,point);setNotice(point?'Location saved.':'Location removed.');setSelected(null);setLat('');setLon('');setCenter(null);await refresh();}
    catch(cause){setError(message(cause));}
    finally{setWorking(false);lock.current=false;}
  }
  function save(){try{void store(parsePoint(lat,lon));}catch(cause){setError(message(cause));}}
  return <Screen scrollRef={scroll}>
    <View style={{flexDirection:'row',justifyContent:'space-between',gap:8}}>
      <Action label={tr("← Itinerary")} onPress={()=>router.navigate({pathname:'/itinerary/[tripId]',params:{tripId}})}/>
      <Action label={tr("Refresh")} disabled={busy} onPress={()=>{setError('');void refresh();}}/>
    </View>
    <Heading title={tr("Your places")} subtitle={data?data.trip.destination+' · Shared itinerary map':'See where your itinerary takes you.'}/>
    {error!==''&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
    {notice!==''&&<Text accessibilityRole="alert" style={{color:theme.accent}}>{notice}</Text>}
    {loading&&<ActivityIndicator color={theme.accent}/>}
    {!loading&&!data&&!error&&<EmptyState title={tr("Map is private")} description={tr("Only accepted trip participants can see it.")}/>}
    {data&&<>
      <Card>
        <Text style={styles.cardTitle}>{tr("Explore the city")}</Text>
        <TextInput accessibilityLabel={tr("City name")} style={styles.input} value={query} onChangeText={setQuery} maxLength={100} placeholder={tr("e.g. Bucharest")} placeholderTextColor={theme.muted} onSubmitEditing={()=>void search()}/>
        <Button label={tr(searching?'Searching…':'Find city')} disabled={searching||!query.trim()} onPress={()=>void search()}/>
        {cities.map(city=><Pressable key={city.id} accessibilityRole="button" onPress={()=>{setCenter({lat:city.lat,lon:city.lon});setCities([]);}} style={{paddingVertical:9,borderTopWidth:1,borderTopColor:theme.border}}><Text style={styles.label}>{city.name}</Text><Text style={styles.subtitle}>{[city.region,city.country].filter(Boolean).join(' · ')}</Text></Pressable>)}
        <Text style={styles.subtitle}>{tr("City search by Open-Meteo / GeoNames. Select an activity below, then tap the map or enter coordinates to save its exact location.")}</Text>
        <Text style={styles.label}>{current&&editable?"Editing: "+current.title:"Choose an itinerary stop to add or edit its location."}</Text>
        <MapCanvas key={mapVersion} pins={pins} center={center} onPick={onPick} readOnly={!editable}/>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
          <Action label={tr("Fit saved places")} onPress={()=>{setCenter(null);setMapVersion(v=>v+1);}}/>
          <Action label={tr("Search places ↗")} onPress={()=>void Linking.openURL('https://www.openstreetmap.org/search?query='+encodeURIComponent(data.trip.destination)).catch(cause=>setError(message(cause)))}/>
        </View>
        <Text style={styles.subtitle}>{pins.length} {tr("of")} {data.items.length} {tr("activities pinned. Map: OpenFreeMap · © OpenMapTiles · OpenStreetMap contributors.")}</Text>
      </Card>
      {current&&<Card>
        <Text style={styles.cardTitle}>{current.title}</Text>
        {editable?<><Text style={styles.subtitle}>{tr("Tap the map or edit coordinates. Save to share this pin with the group.")}</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
            <View style={{flex:1,minWidth:130,gap:6}}><Text style={styles.label}>Latitude</Text><TextInput accessibilityLabel="Latitude" value={lat} onChangeText={setLat} style={styles.input} placeholder="37.5665" placeholderTextColor={theme.muted}/></View>
            <View style={{flex:1,minWidth:130,gap:6}}><Text style={styles.label}>Longitude</Text><TextInput accessibilityLabel="Longitude" value={lon} onChangeText={setLon} style={styles.input} placeholder="126.9780" placeholderTextColor={theme.muted}/></View>
          </View>
          <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}><Action label={tr("Center coordinates")} disabled={busy} onPress={()=>{try{setCenter(parsePoint(lat,lon));setError('');}catch(cause){setError(message(cause));}}}/><Action label={tr("Save pin")} active disabled={busy||!lat.trim()||!lon.trim()} onPress={save}/>{current.latitude!==null&&<Action label={tr("Remove pin")} disabled={busy} onPress={()=>void store(null)}/>}<Action label={tr("Cancel")} disabled={working} onPress={()=>setSelected(null)}/></View>
        </>:<Text style={styles.subtitle}>{tr("Only the organizer or author of an unconfirmed suggestion can change this pin.")}</Text>}
      </Card>}
      <Text style={styles.cardTitle}>{tr("Itinerary stops")}</Text>
      {!data.items.length&&<EmptyState title={tr("No activities yet")} description={tr("Add activities to your itinerary before pinning them.")}/>}
      {data.items.map((item,index)=>{
        const pinned=item.latitude!==null&&item.longitude!==null;
        const canEdit=data.isOwner||(item.author_id===userId&&item.status==='proposed');
        return <Card key={item.id}>
          <View style={{flexDirection:'row',gap:12,alignItems:'center'}}>
            <View style={{width:42,height:42,borderRadius:15,backgroundColor:theme.accentSoft,alignItems:'center',justifyContent:'center'}}><Text style={{color:theme.accent,fontWeight:'700',fontSize:18}}>{index+1}</Text></View>
            <View style={{flex:1,gap:4}}><Text style={styles.cardTitle}>{item.title}</Text><Text style={styles.subtitle}>{[item.activity_date,item.place,pinned?'Pinned':'Not pinned'].filter(Boolean).join(' · ')}</Text></View><Feather name="map-pin" color={pinned?theme.accent:theme.muted} size={21}/>
          </View>
          <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
            {pinned&&<Action label={tr("Locate on map")} onPress={()=>{setCenter({lat:item.latitude!,lon:item.longitude!});setSelected(item.id);setLat(String(item.latitude));setLon(String(item.longitude));scroll.current?.scrollTo({y:0,animated:true});}}/>}
            {canEdit&&<Action label={pinned?'Edit location':'Add pin'} active={selected===item.id} disabled={busy} onPress={()=>{setSelected(item.id);setLat(item.latitude===null?'':String(item.latitude));setLon(item.longitude===null?'':String(item.longitude));if(pinned)setCenter({lat:item.latitude!,lon:item.longitude!});scroll.current?.scrollTo({y:0,animated:true});}}/>}
            {pinned&&<Action label={tr("Open in maps ↗")} onPress={()=>void Linking.openURL('https://www.openstreetmap.org/?mlat='+item.latitude+'&mlon='+item.longitude+'#map=16/'+item.latitude+'/'+item.longitude).catch(cause=>setError(message(cause)))}/>}
          </View>
        </Card>;
      })}
    </>}
  </Screen>;
}
