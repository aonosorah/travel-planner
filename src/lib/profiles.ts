import { supabase } from './supabase';
import { decodePhoto } from './memories';

export const travelStyles = ['Culture','Nature','Food','Adventure','Relaxation','City breaks'] as const;
export const reportReasons = ['Harassment','Spam','Impersonation','Inappropriate content','Other'] as const;
export type Traveler = {
  id:string; username:string|null; display_name:string|null; bio:string|null;
  home_base:string|null; dream_destination:string|null; travel_style:string|null; avatar_path:string|null;
};
export const travelerFields='id,username,display_name,bio,home_base,dream_destination,travel_style,avatar_path';
function client(){if(!supabase)throw new Error('Connect Supabase first.');return supabase;}
export async function getTraveler(id:string){
  const result=await client().from('profiles').select(travelerFields).eq('id',id).maybeSingle();
  if(result.error)throw result.error;
  return result.data as Traveler|null;
}
export async function avatarUrl(path:string){
  const result=await client().storage.from('gachi-avatars').createSignedUrl(path,300);
  if(result.error)throw result.error;
  return result.data.signedUrl;
}
export async function replaceAvatar(userId:string,oldPath:string|null,base64:string|null){
  const db=client(),store=db.storage.from('gachi-avatars');
  let path:string|null=null;
  if(base64){
    const photo=decodePhoto(base64);
    path=userId+'/'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'.'+photo.ext;
    const uploaded=await store.upload(path,photo.buf,{contentType:photo.mime,upsert:false,cacheControl:'0'});
    if(uploaded.error)throw uploaded.error;
  }
  const updated=await db.from('profiles').update({avatar_path:path}).eq('id',userId).select('id').single();
  if(updated.error){if(path)await store.remove([path]);throw updated.error;}
  if(oldPath){const result=await store.remove([oldPath]);if(result.error)throw new Error('Profile updated, but the old file could not be removed. Please retry later.');}
  return path;
}
export async function blockUser(userId:string,target:string){
  const {error}=await client().from('user_blocks').insert({blocker_id:userId,blocked_id:target});
  if(error)throw error;
}
export async function unblockUser(userId:string,target:string){
  const {error}=await client().from('user_blocks').delete().eq('blocker_id',userId).eq('blocked_id',target);
  if(error)throw error;
}
export async function blockedUsers(){
  const {data,error}=await client().rpc('my_blocked_users');
  if(error)throw error;
  return (data??[]) as {id:string;username:string|null;display_name:string|null}[];
}
export async function reportUser(userId:string,target:string,reason:typeof reportReasons[number],details:string){
  const {error}=await client().from('user_reports').insert({reporter_id:userId,reported_id:target,reason,details:details.trim()||null});
  if(error?.code==='23505')throw new Error('A report for this traveler is already pending review.');
  if(error)throw error;
}
export function message(cause:unknown){
  return cause&&typeof cause==='object'&&'message' in cause&&typeof cause.message==='string'?cause.message:'Something went wrong. Please try again.';
}
