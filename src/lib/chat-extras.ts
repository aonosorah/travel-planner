import {notifyUnreadChanged} from './unread-events';
import {decodePhoto} from './memories';
import {togetherDb} from './travel-together';

export type ChatKind='dm'|'group';
export type ChatPost={id:string;sender_id:string;body:string;created_at:string;image_path?:string|null;reply_to?:string|null};
export type ChatReaction={message_id:string;user_id:string;emoji:string};
export const emojis=['❤️','👍','😂','✈️','😍'];
const bucket='gachi-chat-photos';
export async function uploadChatPhoto(kind:ChatKind,self:string,target:string,data:string){
  const photo=decodePhoto(data),path=kind+'/'+self+'/'+target+'/'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'.'+photo.ext;
  const r=await togetherDb().storage.from(bucket).upload(path,photo.buf,{contentType:photo.mime,upsert:false});if(r.error)throw r.error;return path;
}
export async function removeChatPhoto(path:string){await togetherDb().storage.from(bucket).remove([path]);}
export async function chatPhotoUrl(path:string){const r=await togetherDb().storage.from(bucket).createSignedUrl(path,300);if(r.error)throw r.error;return r.data.signedUrl;}
const reactionsTable=(kind:ChatKind)=>kind==='dm'?'dm_reactions':'group_reactions';
export async function loadReactions(kind:ChatKind,ids:string[]){
  const rows:ChatReaction[]=[];
  for(let i=0;i<ids.length;i+=50){const r=await togetherDb().from(reactionsTable(kind)).select('message_id,user_id,emoji').in('message_id',ids.slice(i,i+50));if(r.error)throw r.error;rows.push(...(r.data??[]) as ChatReaction[]);}
  return rows;
}
export async function toggleReaction(kind:ChatKind,id:string,self:string,emoji:string,selected:boolean){
  const table=togetherDb().from(reactionsTable(kind));
  const r=selected?await table.delete().eq('message_id',id).eq('user_id',self).eq('emoji',emoji):await table.insert({message_id:id,user_id:self,emoji});if(r.error)throw r.error;
}
export async function typingUsers(kind:ChatKind,target:string,self:string){
  let query=togetherDb().from('chat_typing').select('user_id').eq('kind',kind).gt('updated_at',new Date(Date.now()-10000).toISOString()).neq('user_id',self);
  query=kind==='dm'?query.eq('user_id',target).eq('target',self):query.eq('target',target);
  const r=await query;if(r.error)throw r.error;return (r.data??[]).map(row=>row.user_id as string);
}
export async function setTyping(kind:ChatKind,target:string,self:string,active:boolean){
  const query=togetherDb().from('chat_typing');
  if(!active){await query.delete().eq('kind',kind).eq('target',target).eq('user_id',self);return;}
  const r=await query.update({updated_at:new Date().toISOString()}).eq('kind',kind).eq('target',target).eq('user_id',self).select('user_id');
  if(r.error)throw r.error;
  if(!r.data?.length){const added=await togetherDb().from('chat_typing').insert({kind,target,user_id:self});if(added.error&&added.error.code!=='23505')throw added.error;}
}
export async function groupHistory(tripId:string,before?:ChatPost){
  let q=togetherDb().from('trip_chat_messages').select('*').eq('trip_id',tripId);
  if(before)q=q.or('created_at.lt.'+before.created_at+',and(created_at.eq.'+before.created_at+',id.lt.'+before.id+')');
  const r=await q.order('created_at',{ascending:false}).order('id',{ascending:false}).limit(50);if(r.error)throw r.error;return (r.data??[]) as ChatPost[];
}
export async function sendGroup(trip:string,self:string,body:string,reply:string|null,photo:string|null){
  const r=await togetherDb().from('trip_chat_messages').insert({trip_id:trip,sender_id:self,body:body.trim()||'📷',reply_to:reply,image_path:photo});if(r.error)throw r.error;
}


export async function unreadGroupCount(){
  const r=await togetherDb().rpc('unread_group_chat_count');if(r.error)throw r.error;return Number(r.data??0);
}
export async function markGroupRead(posts:ChatPost[],self:string){
  const ids=posts.filter(p=>p.sender_id!==self).map(p=>p.id);if(!ids.length)return;
  const existing=await togetherDb().from('trip_chat_reads').select('message_id').eq('user_id',self).in('message_id',ids);if(existing.error)throw existing.error;
  const read=new Set((existing.data??[]).map(r=>r.message_id)),unread=ids.filter(id=>!read.has(id));if(!unread.length)return;
  const r=await togetherDb().from('trip_chat_reads').upsert(unread.map(message_id=>({message_id,user_id:self})),{onConflict:'message_id,user_id',ignoreDuplicates:true});
  if(r.error)throw r.error;notifyUnreadChanged();
}
