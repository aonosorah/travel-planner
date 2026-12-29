import Feather from '@expo/vector-icons/Feather';
import {router,useFocusEffect} from 'expo-router';
import {useCallback,useState} from 'react';
import {ActivityIndicator,Pressable,Text,View} from 'react-native';
import {useAuth} from '../components/auth';
import {useLocale} from '../components/locale';
import {useTheme} from '../components/theme';
import {TravelerAvatar} from '../components/traveler-avatar';
import {Button,Card,EmptyState,Heading,Screen,useAppStyles} from '../components/ui';
import {inbox,type Conversation} from '../lib/direct-messages';
import {message} from '../lib/profiles';
import {listAlbums,type AlbumTrip} from '../lib/memories';

export default function Messages(){
  const {session,loading}=useAuth(),{t}=useLocale();
  if(!session)return <Screen><Heading title={t('Messages')} subtitle={t('Plan together, one message at a time.')}/><EmptyState title={t(loading?'Loading your account':'Sign in to connect')} description={t('Private conversations with your friends.')}/>{!loading&&<Button label={t('Open profile')} onPress={()=>router.navigate('/profile')}/>}</Screen>;
  return <Inbox key={session.user.id} self={session.user.id}/>;
}
function Inbox({self}:{self:string}){
  const {theme}=useTheme(),{t,locale}=useLocale(),styles=useAppStyles();
  const [groups,setGroups]=useState<AlbumTrip[]>([]);
  const [rows,setRows]=useState<Conversation[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useFocusEffect(useCallback(()=>{
    let active=true,busy=false;
    async function refresh(){
      if(busy)return;busy=true;
      try{const result=await inbox();if(active){setRows(result);setError('');}}
      catch(cause){if(active){setRows([]);setError(message(cause));}}
      finally{busy=false;if(active)setLoading(false);}
    }
    setLoading(true);void refresh();void listAlbums(self).then(r=>{if(active)setGroups(r);}).catch(()=>{if(active)setGroups([]);});
    const timer=setInterval(refresh,8000);
    return()=>{active=false;clearInterval(timer);};
  },[self]));
  const unread=rows.reduce((n,row)=>n+Number(row.unread_count),0);
  return <Screen>
    <Heading title={t('Messages')} subtitle={t('Plan together, one message at a time.')}/>
    {loading?<ActivityIndicator color={theme.accent}/>:error?<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>:<>
      {groups.length>0&&<Card><Text style={styles.cardTitle}>{t('Trip group chats')}</Text>{groups.map(g=><Pressable key={g.id} accessibilityRole="button" accessibilityLabel={t('Trip group chat')+' · '+g.destination} onPress={()=>router.push({pathname:'/group-chat/[tripId]',params:{tripId:g.id}})} style={{flexDirection:'row',alignItems:'center',gap:10,padding:10,backgroundColor:theme.background,borderRadius:12}}><Feather name="users" size={22} color={theme.accent}/><Text style={[styles.label,{flex:1}]}>{g.destination}</Text><Feather name="chevron-right" size={18} color={theme.muted}/></Pressable>)}</Card>}
      {unread>0&&<Text style={{color:theme.accent,fontWeight:'700'}}>{unread} {t(unread===1?'unread message':'unread messages')}</Text>}
      {!rows.length?<><EmptyState title={t('No conversations yet')} description={t('Add a friend to start chatting.')}/><Button label={t('Find friends')} onPress={()=>router.navigate('/friends')}/></>:<Card style={{gap:0,padding:0}}>
        {rows.map((row,index)=>{
          const name=row.display_name||row.username||t('Traveler'),count=Number(row.unread_count);
          return <Pressable key={row.friend_id} accessibilityRole="button" accessibilityLabel={t('Chat with')+' '+name} onPress={()=>router.push({pathname:'/chat/[userId]',params:{userId:row.friend_id}})} style={({pressed})=>({padding:16,gap:12,flexDirection:'row',alignItems:'center',borderTopWidth:index?1:0,borderColor:theme.border,opacity:pressed?.7:1})}>
            <TravelerAvatar name={name} path={row.avatar_path} size={48}/>
            <View style={{flex:1,minWidth:0,gap:5}}><Text numberOfLines={1} style={{color:theme.ink,fontSize:16,fontWeight:'700'}}>{name}</Text><Text numberOfLines={1} style={{color:count?theme.ink:theme.muted,fontWeight:count?'600':'400',fontSize:13}}>{row.last_body?(row.last_sender===self?t('You')+': ':'')+row.last_body:t('Start a conversation')}</Text></View>
            <View style={{alignItems:'flex-end',gap:6}}>{row.last_at&&<Text style={{color:theme.muted,fontSize:11}}>{new Date(row.last_at).toLocaleDateString(locale,{month:'short',day:'numeric'})}</Text>}{count>0?<View style={{backgroundColor:theme.accent,borderRadius:12,paddingHorizontal:8,paddingVertical:3}}><Text style={{color:theme.onAccent,fontWeight:'700',fontSize:11}}>{count>99?'99+':count}</Text></View>:<Feather name="chevron-right" size={18} color={theme.muted}/>}</View>
          </Pressable>;
        })}
      </Card>}
      <Text style={styles.subtitle}>{t('Private conversations with your friends.')}</Text>
    </>}
  </Screen>;
}
