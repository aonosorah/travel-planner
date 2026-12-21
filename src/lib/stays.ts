import { supabase } from './supabase';
import { parseMinor, type Currency } from './budget';

export const providers = [
  { name: 'KAYAK', url: 'https://www.kayak.com.br/hoteis' },
  { name: 'Decolar', url: 'https://www.decolar.com/hoteis' },
  { name: 'Hoteis.com', url: 'https://www.hoteis.com/' },
  { name: 'Booking.com', url: 'https://www.booking.com/' },
] as const;

export type Stay = { id:string; trip_id:string; author_id:string|null; name:string; booking_url:string; area:string; notes:string; currency:Currency; total_minor:number|null; guests:number; created_at:string };
export type StayForm = { name:string; booking_url:string; area:string; notes:string; currency:Currency; total:string; guests:string };
type Vote = { stay_id:string; user_id:string };

function client() {
  if (!supabase) throw new Error('Connect Supabase first.');
  return supabase;
}

export function safeUrl(value:string) {
  let url:URL;
  try { url = new URL(value.trim()); } catch { throw new Error('Enter a valid HTTPS hotel link.'); }
  if(url.protocol !== 'https:' || !url.hostname.includes('.') || url.username || url.password || url.href.length > 2048) throw new Error('Use a public HTTPS hotel link without credentials.');
  return url.href;
}

export async function loadStays(tripId:string,userId:string) {
  const db=client();
  const trip=await db.from('trips').select('id,owner_id,destination,travel_window').eq('id',tripId).maybeSingle();
  if(trip.error)throw trip.error;
  if(!trip.data)return null;
  const members=await db.from('trip_members').select('user_id').eq('trip_id',tripId);
  if(members.error)throw members.error;
  const participantIds=[...new Set([trip.data.owner_id,...(members.data??[]).map(m=>m.user_id)])];
  if(!participantIds.includes(userId))return null;
  const [stays,votes]=await Promise.all([
    db.from('trip_stays').select('*').eq('trip_id',tripId).order('created_at',{ascending:false}),
    db.from('trip_stay_votes').select('stay_id,user_id').eq('trip_id',tripId)
  ]);
  if(stays.error)throw stays.error;
  if(votes.error)throw votes.error;
  return {trip:trip.data,isOwner:trip.data.owner_id===userId,participants:participantIds.length,stays:(stays.data??[]) as Stay[],votes:(votes.data??[]) as Vote[]};
}
export type StayData=NonNullable<Awaited<ReturnType<typeof loadStays>>>;

export async function saveStay(tripId:string,userId:string,form:StayForm,id:string|null) {
  const name=form.name.trim();
  if(!name || name.length>120)throw new Error('Enter the hotel name (1–120 characters).');
  if(!/^\d+$/.test(form.guests) || Number(form.guests)<1 || Number(form.guests)>100)throw new Error('Enter 1–100 travelers.');
  const total_minor=form.total.trim()?parseMinor(form.total,form.currency):null;
  if(total_minor===0)throw new Error('Enter a positive quote or leave it blank.');
  const values={name,booking_url:safeUrl(form.booking_url),area:form.area.trim(),notes:form.notes.trim(),currency:form.currency,total_minor,guests:Number(form.guests)};
  const db=client();
  const result=id?await db.from('trip_stays').update(values).eq('trip_id',tripId).eq('id',id).select('id').single():await db.from('trip_stays').insert({...values,trip_id:tripId,author_id:userId});
  if(result.error)throw result.error;
}
export async function removeStay(tripId:string,id:string) {
  const r=await client().from('trip_stays').delete().eq('trip_id',tripId).eq('id',id).select('id').single();
  if(r.error)throw r.error;
}
export async function voteStay(tripId:string,userId:string,id:string,active:boolean) {
  const db=client();
  const r=active?await db.from('trip_stay_votes').delete().eq('trip_id',tripId).eq('stay_id',id).eq('user_id',userId):await db.from('trip_stay_votes').insert({trip_id:tripId,stay_id:id,user_id:userId});
  if(r.error)throw r.error;
}
