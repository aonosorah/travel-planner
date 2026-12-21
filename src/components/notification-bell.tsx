import Feather from '@expo/vector-icons/Feather';
import { router,useFocusEffect } from 'expo-router';
import { useCallback,useState } from 'react';
import { Pressable,Text,View } from 'react-native';
import { useAuth } from './auth';
import { useTheme } from './theme';
import { unreadCount } from '../lib/notifications';

export function NotificationBell(){
  const {session}=useAuth();
  if(!session)return null;
  return <Bell key={session.user.id} userId={session.user.id}/>;
}
function Bell({userId}:{userId:string}){
  const {theme}=useTheme();
  const [count,setCount]=useState(0);
  useFocusEffect(useCallback(()=>{
    let active=true;
    async function refresh(){try{const next=await unreadCount(userId);if(active)setCount(next);}catch{if(active)setCount(0);}}
    void refresh();const timer=setInterval(()=>void refresh(),30000);
    return()=>{active=false;clearInterval(timer);};
  },[userId]));
  return <Pressable accessibilityRole="button" accessibilityLabel={'Notifications: '+count+' unread'} onPress={()=>router.push('/notifications')} style={{width:44,height:44,borderRadius:22,backgroundColor:theme.accentSoft,alignItems:'center',justifyContent:'center'}}>
    <Feather name="bell" color={theme.accent} size={21}/>
    {count>0&&<View style={{position:'absolute',right:-4,top:-4,minWidth:19,height:19,borderRadius:10,paddingHorizontal:3,backgroundColor:theme.accent,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:10,fontWeight:'700',color:theme.onAccent}}>{count>99?'99+':count}</Text></View>}
  </Pressable>;
}
