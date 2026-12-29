import { supabase } from './supabase';
import {notifyUnreadChanged} from './unread-events';
import type { PublicProfile } from './friends';

export type NotificationType='friend_request'|'friend_accepted'|'trip_invitation'|'join_request'|'join_accepted'|'join_declined'|'invitation_accepted'|'invitation_declined'|'trip_changed'|'itinerary_proposed'|'itinerary_confirmed'|'itinerary_changed'|'checklist_assigned';
export type Notice={id:string;recipient_id:string;actor_id:string|null;trip_id:string|null;event_type:NotificationType;is_read:boolean;created_at:string};
function client(){if(!supabase)throw new Error('Connect Supabase first.');return supabase;}
export async function unreadCount(userId:string){
  const r=await client().from('notifications').select('id',{count:'exact',head:true}).eq('recipient_id',userId).eq('is_read',false);
  if(r.error)throw r.error;return r.count??0;
}
export async function loadNotifications(userId:string,limit:number){
  const db=client();
  const result=await db.from('notifications').select('*').eq('recipient_id',userId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(limit);
  if(result.error)throw result.error;
  const notices=(result.data??[]) as Notice[];
  const ids=[...new Set(notices.flatMap(n=>n.actor_id?[n.actor_id]:[]))];
  const trips=[...new Set(notices.flatMap(n=>n.trip_id?[n.trip_id]:[]))];
  const people=new Map<string,PublicProfile>(),destinations=new Map<string,string>();
  for(let i=0;i<ids.length;i+=50){
    const r=await db.from('profiles').select('id,username,display_name').in('id',ids.slice(i,i+50));if(r.error)throw r.error;
    for(const p of r.data??[])people.set(p.id,p);
  }
  for(let i=0;i<trips.length;i+=50){
    const r=await db.from('trips').select('id,destination').in('id',trips.slice(i,i+50));if(r.error)throw r.error;
    for(const t of r.data??[])destinations.set(t.id,t.destination);
  }
  const count=await unreadCount(userId);
  return {notices,people,destinations,count};
}
export type NotificationData=Awaited<ReturnType<typeof loadNotifications>>;
export async function markRead(userId:string,id?:string){
  let query=client().from('notifications').update({is_read:true}).eq('recipient_id',userId).eq('is_read',false);
  if(id)query=query.eq('id',id);
  const r=await query;if(r.error)throw r.error;
  notifyUnreadChanged();
}
