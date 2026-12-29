import {supabase} from './supabase';
import type {CloudTrip} from './trips';
import type {PublicProfile} from './friends';
import type {Vote} from './collaboration';

export const pollKinds=['destination','hotel','activity','dates'] as const;
export type PollKind=typeof pollKinds[number];
export type Poll={id:string;trip_id:string;author_id:string;kind:PollKind;question:string;options:string[];closed:boolean;created_at:string};
export type PollVote={poll_id:string;user_id:string;option_index:number;vote:Vote};
export function togetherDb(){if(!supabase)throw new Error('Connect Supabase first.');return supabase;}
export async function tripTeam(tripId:string,self:string){
  const db=togetherDb();
  const trip=await db.from('trips').select('id,owner_id,destination,starts_on,ends_on,travel_window').eq('id',tripId).maybeSingle();
  if(trip.error)throw trip.error;if(!trip.data)return null;
  const members=await db.from('trip_members').select('user_id').eq('trip_id',tripId);
  if(members.error)throw members.error;
  const ids=[...new Set([trip.data.owner_id,...(members.data??[]).map(m=>m.user_id)])];
  if(!ids.includes(self))return null;
  const people=new Map<string,PublicProfile>();
  for(let i=0;i<ids.length;i+=50){
    const r=await db.from('profiles').select('id,username,display_name').in('id',ids.slice(i,i+50));
    if(r.error)throw r.error;for(const person of r.data??[])people.set(person.id,person);
  }
  return {trip:trip.data as Pick<CloudTrip,'id'|'owner_id'|'destination'|'starts_on'|'ends_on'|'travel_window'>,ids,people};
}
export async function loadPolls(tripId:string,self:string){
  const team=await tripTeam(tripId,self);if(!team)return null;
  const db=togetherDb(),p=await db.from('trip_polls').select('*').eq('trip_id',tripId).order('created_at',{ascending:false}).limit(100);
  if(p.error)throw p.error;
  const polls=(p.data??[]) as Poll[],votes:PollVote[]=[];
  for(let i=0;i<polls.length;i+=30){
    const r=await db.from('trip_poll_votes').select('*').in('poll_id',polls.slice(i,i+30).map(x=>x.id));
    if(r.error)throw r.error;votes.push(...(r.data??[]) as PollVote[]);
  }
  return {...team,polls,votes};
}
export function calendarDate(s:string){
  const v=s.trim();if(!v)return null;
  const d=new Date(v+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000')||isNaN(+d)||d.toISOString().slice(0,10)!==v)throw new Error('Use a valid date (YYYY-MM-DD).');return v;
}
export function daysUntil(date:string|null|undefined,now=new Date()){
  if(!date)return null;
  const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
  return Math.round((Date.parse(date+'T00:00:00Z')-today)/86400000);
}
export async function setTripDates(trip:string,self:string,start:string,end:string){
  const starts_on=calendarDate(start),ends_on=calendarDate(end);
  if(ends_on&&(!starts_on||ends_on<starts_on))throw new Error('End date must be on or after the start date.');
  const r=await togetherDb().from('trips').update({starts_on,ends_on}).eq('id',trip).eq('owner_id',self).select('id').single();if(r.error)throw r.error;
}
export async function createPoll(trip:string,self:string,kind:PollKind,question:string,raw:string){
  const options=[...new Set(raw.split('\n').map(s=>s.trim()).filter(Boolean))];
  if(question.trim().length<1||question.length>120||options.length<2||options.length>10||options.some(s=>s.length>120))throw new Error('Enter a question and 2–10 options, one per line.');
  if(kind==='dates')for(const date of options)calendarDate(date);
  const r=await togetherDb().from('trip_polls').insert({trip_id:trip,author_id:self,kind,question:question.trim(),options});if(r.error)throw r.error;
}
export async function votePoll(poll:string,self:string,index:number,vote:Vote|null){
  const table=togetherDb().from('trip_poll_votes');
  if(!vote){const r=await table.delete().eq('poll_id',poll).eq('user_id',self).eq('option_index',index);if(r.error)throw r.error;return;}
  const r=await table.update({vote}).eq('poll_id',poll).eq('user_id',self).eq('option_index',index).select('poll_id');
  if(r.error)throw r.error;
  if(!r.data?.length){const added=await togetherDb().from('trip_poll_votes').insert({poll_id:poll,user_id:self,option_index:index,vote});if(added.error)throw added.error;}
}
export async function closePoll(id:string,closed:boolean){
  const r=await togetherDb().from('trip_polls').update({closed}).eq('id',id).select('id').single();if(r.error)throw r.error;
}
