import { supabase } from './supabase';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

function db(){if(!supabase)throw new Error('Connect Supabase first.');return supabase;}
export const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function createTripLink(tripId:string){
  const {data,error}=await db().rpc('rotate_trip_link',{target:tripId});
  if(error)throw error;
  if(typeof data!=='string'||!uuidPattern.test(data))throw new Error('Link unavailable.');
  return data;
}
export async function getTripLink(tripId:string){
  const {data,error}=await db().from('trip_share_links').select('token,expires_at').eq('trip_id',tripId).maybeSingle();
  if(error)throw error;
  return data as {token:string;expires_at:string}|null;
}
export async function revokeTripLink(tripId:string){
  const {error}=await db().from('trip_share_links').delete().eq('trip_id',tripId);
  if(error)throw error;
}
export function inviteUrl(token:string){
  const base=process.env.EXPO_PUBLIC_APP_URL?.replace(/\/+$/,'');
  if(base&&/^https:\/\//.test(base))return base+'/join/'+token;
  if(Platform.OS==='web')return new URL('/join/'+token,window.location.origin).href;
  return Linking.createURL('join/'+token);
}
export async function redeemTripLink(token:string){
  const {data,error}=await db().rpc('request_trip_by_link',{link_token:token});
  if(error)throw error;
  return data as 'member'|'pending'|'accepted'|'declined';
}
export type Vote='yes'|'maybe'|'no';
export type ActivityVote={item_id:string;user_id:string;vote:Vote};
export async function loadVotes(itemIds:string[]){
  const votes:ActivityVote[]=[];
  for(let i=0;i<itemIds.length;i+=50){
    const {data,error}=await db().from('itinerary_votes').select('item_id,user_id,vote').in('item_id',itemIds.slice(i,i+50));
    if(error)throw error;
    votes.push(...(data??[]) as ActivityVote[]);
  }
  return votes;
}
export async function setVote(itemId:string,vote:Vote|null){
  const result=await db().rpc('cast_itinerary_vote',{item:itemId,choice:vote});
  if(result.error)throw result.error;
}
