import { useLocale } from "../components/locale";
import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect } from 'expo-router';
import { useCallback,useRef,useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useAuth } from '../components/auth';
import { useTheme } from '../components/theme';
import { Button, Card, EmptyState, Heading, ResponsiveGrid, Screen, useAppStyles } from '../components/ui';
import { listAlbums,type AlbumTrip } from '../lib/memories';

export default function Memories(){
  const {t:tr}=useLocale();
  const {session,loading}=useAuth();
  if(loading)return <Screen><Heading title={tr("Memories")} subtitle={tr("Loading your account…")}/></Screen>;
  if(!session)return <Screen><Heading title={tr("Memories")} subtitle={tr("A little piece of every place you have been.")}/><EmptyState title={tr("Your travel albums")} description={tr("Sign in to share private albums with your travel companions.")}/><Button label={tr("Sign in")} onPress={()=>router.navigate('/profile')}/></Screen>;
  return <Albums key={session.user.id} userId={session.user.id}/>;
}
function Albums({userId}:{userId:string}){
  const {t:tr}=useLocale();
  const {theme}=useTheme();const styles=useAppStyles();
  const [trips,setTrips]=useState<AlbumTrip[]>([]);
  const [loading,setLoading]=useState(true),[error,setError]=useState('');
  const gen=useRef(0);
  const refresh=useCallback(async()=>{
    const current=++gen.current;setLoading(true);setError('');
    try{const next=await listAlbums(userId);if(current===gen.current)setTrips(next);}
    catch(cause){if(current===gen.current)setError(cause&&typeof cause==='object'&&'message' in cause?String(cause.message):'Could not load albums.');}
    finally{if(current===gen.current)setLoading(false);}
  },[userId]);
  useFocusEffect(useCallback(()=>{void refresh();return()=>{gen.current++;};},[refresh]));
  return <Screen>
    <Heading title={tr("Memories")} subtitle={tr("Keep the places, people and little moments that made the trip yours.")}/>
    {Boolean(error)&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
    {loading&&<ActivityIndicator color={theme.accent}/>}
    {!loading&&!trips.length&&!error&&<><EmptyState title={tr("Your first travel album")} description={tr("Create or join a trip to start collecting memories.")}/><Button label={tr("Explore trips")} onPress={()=>router.navigate('/trips')}/></>}
    <ResponsiveGrid minItemWidth={250} maxColumns={3}>
      {trips.map(trip=><Pressable key={trip.id} accessibilityRole="button" onPress={()=>router.push({pathname:'/album/[tripId]',params:{tripId:trip.id}})}>
          <Card>
            <View style={{height:110,backgroundColor:theme.accentSoft,borderRadius:theme.radius,alignItems:'center',justifyContent:'center'}}><Feather name="image" size={36} color={theme.accent}/></View>
            <Text style={styles.cardTitle}>{trip.destination}</Text>
            {!!trip.travel_window&&<Text style={styles.subtitle}>{trip.travel_window}</Text>}
            <Text style={{color:theme.accent,fontWeight:'700'}}>{tr("Open album →")}</Text>
          </Card>
        </Pressable>)}
    </ResponsiveGrid>
    <Button label={tr("Refresh albums")} disabled={loading} onPress={()=>void refresh()}/>
  </Screen>;
}
