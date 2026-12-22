import { useLocale } from "../components/locale";
import Feather from '@expo/vector-icons/Feather';
import { router,useFocusEffect } from 'expo-router';
import { useCallback,useRef,useState } from 'react';
import { ActivityIndicator,Pressable,Text,View } from 'react-native';
import { useAuth } from '../components/auth';
import { useTheme } from '../components/theme';
import { Button,Card,EmptyState,Heading,Screen,useAppStyles } from '../components/ui';
import { loadNotifications,markRead,type Notice,type NotificationData,type NotificationType } from '../lib/notifications';

const content:Record<NotificationType,{title:string;body:string;icon:'users'|'user-plus'|'mail'|'check-circle'|'x-circle'|'calendar'|'list'|'briefcase'}>={
  friend_request:{title:'New friend request',body:'sent you a friend request.',icon:'user-plus'},
  friend_accepted:{title:'Friendship accepted',body:'accepted your friend request.',icon:'users'},
  trip_invitation:{title:'You’re invited!',body:'invited you to a trip.',icon:'mail'},
  join_request:{title:'A friend wants to join',body:'asked to join your trip.',icon:'users'},
  join_accepted:{title:'You’re going!',body:'accepted your request to join.',icon:'check-circle'},
  join_declined:{title:'Join request declined',body:'declined your request to join.',icon:'x-circle'},
  invitation_accepted:{title:'Your invitation was accepted',body:'is joining your trip.',icon:'check-circle'},
  invitation_declined:{title:'Invitation declined',body:'declined your trip invitation.',icon:'x-circle'},
  trip_changed:{title:'Travel plan updated',body:'updated the trip details.',icon:'briefcase'},
  itinerary_proposed:{title:'New itinerary suggestion',body:'suggested an activity.',icon:'calendar'},
  itinerary_confirmed:{title:'Activity confirmed',body:'approved your itinerary suggestion.',icon:'check-circle'},
  itinerary_changed:{title:'Itinerary updated',body:'updated the shared itinerary.',icon:'calendar'},
  checklist_assigned:{title:'New task for you',body:'assigned you a group checklist task.',icon:'list'},
};
function errorText(cause:unknown){return cause&&typeof cause==='object'&&'message' in cause&&typeof cause.message==='string'?cause.message:'Unable to load notifications.';}
function Action({label,onPress,disabled=false}:{label:string;onPress:()=>void;disabled?:boolean}){
  const {theme}=useTheme();
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={({pressed})=>({borderRadius:20,paddingVertical:10,paddingHorizontal:13,borderWidth:1,borderColor:theme.border,backgroundColor:theme.background,opacity:disabled||pressed?0.6:1})}><Text style={{color:theme.ink,fontSize:13,fontWeight:'700'}}>{label}</Text></Pressable>;
}
export default function NotificationsRoute(){
  const {t:tr}=useLocale();
  const {session,loading}=useAuth();
  if(loading)return <Screen><Heading title={tr("Notifications")} subtitle={tr("Loading your account…")}/></Screen>;
  if(!session)return <Screen><Heading title={tr("Notifications")} subtitle={tr("Stay in the loop.")}/><EmptyState title={tr("Sign in to see notifications")} description={tr("Friend requests and trip updates will appear here.")}/><Button label={tr("Sign in")} onPress={()=>router.navigate('/profile')}/></Screen>;
  return <Inbox key={session.user.id} userId={session.user.id}/>;
}
function Inbox({userId}:{userId:string}){
  const {t:tr}=useLocale();
  const {theme}=useTheme();const styles=useAppStyles();
  const [data,setData]=useState<NotificationData|null>(null),[loading,setLoading]=useState(true),[working,setWorking]=useState(false),[error,setError]=useState('');
  const [unreadOnly,setUnreadOnly]=useState(false),[limit,setLimit]=useState(50);
  const gen=useRef(0),lock=useRef(false);
  const refresh=useCallback(async()=>{
    const current=++gen.current;
    try{const next=await loadNotifications(userId,limit);if(current===gen.current){setData(next);setError('');}}
    catch(cause){if(current===gen.current)setError(errorText(cause));}
    finally{if(current===gen.current)setLoading(false);}
  },[userId,limit]);
  useFocusEffect(useCallback(()=>{
    void refresh();const timer=setInterval(()=>{if(!lock.current)void refresh();},30000);
    return()=>{gen.current++;clearInterval(timer);};
  },[refresh]));
  function navigate(item:Notice){
    if(item.event_type.startsWith('friend_'))router.push('/friends');
    else if(item.trip_id&&item.event_type.startsWith('itinerary_'))router.push({pathname:'/itinerary/[tripId]',params:{tripId:item.trip_id}});
    else if(item.trip_id&&item.event_type==='checklist_assigned')router.push({pathname:'/checklist/[tripId]',params:{tripId:item.trip_id,view:'shared'}});
    else router.push('/trips');
  }
  async function read(item?:Notice,open=false){
    if(lock.current)return;lock.current=true;setWorking(true);setError('');
    try{
      if(!item||!item.is_read)await markRead(userId,item?.id);
      if(item&&open)navigate(item);else await refresh();
    }catch(cause){setError(errorText(cause));}
    finally{lock.current=false;setWorking(false);}
  }
  const notices=(data?.notices??[]).filter(n=>!unreadOnly||!n.is_read);
  return <Screen>
    <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8}}>
      <Action label={tr("← Home")} onPress={()=>router.navigate('/')}/>
      <Action label={tr("Refresh")} disabled={working} onPress={()=>{setLoading(true);void refresh();}}/>
    </View>
    <Heading title={tr("Notifications")} subtitle={tr("Stay in the loop with your travel companions.")}/>
    {error!==''&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
    {loading&&<ActivityIndicator color={theme.accent}/>}
    {data&&<>
      <View style={{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8}}>
        <Text style={[styles.label,{color:theme.accent}]}>{data.count} {tr("unread")}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>
          <Action label={unreadOnly?'Show all':'Unread only'} onPress={()=>setUnreadOnly(v=>!v)}/>
          <Action label={tr("Mark all as read")} disabled={working||data.count===0} onPress={()=>void read()}/>
        </View>
      </View>
      {!notices.length&&<EmptyState title={unreadOnly?'No unread notifications':'All quiet for now'} description={unreadOnly?'You are caught up with the loaded notifications.':'New friend requests, invitations and shared trip updates will appear here.'}/>}
      {notices.map(item=>{
        const info=content[item.event_type];const p=item.actor_id?data.people.get(item.actor_id):null;
        const actor=p?.display_name||(p?.username?'@'+p.username:'A traveler');
        const destination=item.trip_id?data.destinations.get(item.trip_id):null;
        return <Card key={item.id}>
          <Pressable accessibilityRole="button" accessibilityLabel={info.title+'; '+(item.is_read?'read':'unread')+'; open details'} disabled={working} onPress={()=>void read(item,true)} style={{flexDirection:'row',alignItems:'flex-start',gap:12}}>
            <View style={{backgroundColor:theme.accentSoft,borderRadius:15,width:46,height:46,alignItems:'center',justifyContent:'center'}}><Feather name={info.icon} size={23} color={theme.accent}/></View>
            <View style={{flex:1,gap:5}}>
              <Text style={{color:theme.ink,fontWeight:item.is_read?'500':'700',fontSize:17}}>{info.title}</Text>
              <Text style={styles.subtitle}>{actor} {info.body}{destination?' · '+destination:''}</Text>
              <Text style={{color:theme.muted,fontSize:12}}>{new Date(item.created_at).toLocaleString()}</Text>
            </View>
            {!item.is_read&&<View accessibilityLabel={tr("Unread")} style={{width:9,height:9,borderRadius:5,backgroundColor:theme.accent,marginTop:6}}/>}
            <Feather name="chevron-right" size={18} color={theme.muted}/>
          </Pressable>
          {!item.is_read&&<Action label={tr("Mark as read")} disabled={working} onPress={()=>void read(item)}/>}
        </Card>;
      })}
      {data.notices.length>=limit&&limit<1000&&<Button label={tr("Load older notifications")} disabled={working} onPress={()=>{setLoading(true);setLimit(n=>Math.min(n+50,1000));}}/>}
    </>}
  </Screen>;
}
