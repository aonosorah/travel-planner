import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Platform} from 'react-native';
import {supabase} from './supabase';
const KEY='gachi:push-device-v1';
export const nativePushAvailable=Constants.executionEnvironment!=='storeClient'&&!!(Constants.expoConfig?.extra?.eas?.projectId??Constants.easConfig?.projectId);
export async function enableDevicePush(){
  if(!supabase||!nativePushAvailable)throw new Error('Push requires a configured native development or store build.');
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user)throw new Error('Sign in first.');
  const Notifications=await import('expo-notifications');
  if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('gachi',{name:'Gachi',importance:3}); // AndroidImportance.DEFAULT
  let status=(await Notifications.getPermissionsAsync()).status;
  if(status!=='granted')status=(await Notifications.requestPermissionsAsync()).status;
  if(status!=='granted')throw new Error('Notification permission was not granted.');
  const projectId=Constants.expoConfig?.extra?.eas?.projectId??Constants.easConfig?.projectId;
  const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
  const {error}=await supabase.rpc('register_push_device',{device_token:token});
  if(error)throw error;
  await AsyncStorage.setItem(KEY,JSON.stringify({token,userId:user.id}));
}
async function stored(){const raw=await AsyncStorage.getItem(KEY);return raw?JSON.parse(raw) as {token:string;userId:string}:null;}
export async function devicePushEnabled(){
  if(!supabase)return false;
  const local=await stored();if(!local)return false;
  const {data:{session}}=await supabase.auth.getSession();
  return session?.user.id===local.userId;
}
export async function disableDevicePush(){
  if(!supabase)return;
  const local=await stored();if(!local)return;
  const {data:{session}}=await supabase.auth.getSession();
  if(session?.user.id===local.userId){
    const {error}=await supabase.from('push_devices').delete().eq('token',local.token).eq('user_id',local.userId);
    if(error)throw error;
  }
  await AsyncStorage.removeItem(KEY);
}
