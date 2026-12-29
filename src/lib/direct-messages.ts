import { supabase } from './supabase';
import {notifyUnreadChanged} from './unread-events';

export type Conversation = {friend_id:string;username:string|null;display_name:string|null;avatar_path:string|null;last_body:string|null;last_at:string|null;last_sender:string|null;unread_count:number};
export type DirectMessage = {id:string;sender_id:string;recipient_id:string;body:string;created_at:string;read_at:string|null;image_path?:string|null;reply_to?:string|null};
function client(){if(!supabase)throw new Error('Connect Supabase first.');return supabase;}
export async function unreadMessageCount(userId:string){
  const {count,error}=await client().from('direct_messages').select('id',{count:'exact',head:true}).eq('recipient_id',userId).is('read_at',null);
  if(error)throw error;
  return count??0;
}
export async function inbox(peer?:string){
  const {data,error}=await client().rpc('direct_message_inbox',peer?{peer}:{});
  if(error)throw error;
  return (data??[]) as Conversation[];
}
export async function history(peer:string,before?:DirectMessage){
  const {data,error}=await client().rpc('direct_message_history',{peer,...(before?{before_at:before.created_at,before_id:before.id}:{})});
  if(error)throw error;
  return (data??[]) as DirectMessage[];
}
export async function sendMessage(self:string,peer:string,body:string,reply?:string|null,photo?:string|null){
  const {error}=await client().from('direct_messages').insert({sender_id:self,recipient_id:peer,body:body.trim()||'📷',...(reply?{reply_to:reply}:{}),...(photo?{image_path:photo}:{})});
  if(error)throw error;
}
export async function markRead(peer:string,rows:DirectMessage[],self:string){
  const ids=rows.filter(m=>m.recipient_id===self&&!m.read_at).map(m=>m.id);
  if(!ids.length)return;
  const {error}=await client().rpc('mark_direct_messages_read',{peer,message_ids:ids});
  if(error)throw error;
  notifyUnreadChanged();
}
