import { supabase } from './supabase';
export const kinds=['flight','train','bus','stay','car','activity','other'] as const;
export const statuses=['planned','confirmed','cancelled'] as const;
export type Kind=typeof kinds[number];
export type Status=typeof statuses[number];
export type Scope='personal'|'shared';
export type ReservationForm={kind:Kind;title:string;provider:string;origin:string;destination:string;starts_on:string;starts_at:string;ends_on:string;ends_at:string;status:Status;confirmation_code:string;notes:string};
export type Reservation={id:string;trip_id:string;author_id:string;scope:Scope;created_at:string;kind:Kind;title:string;provider:string|null;origin:string|null;destination:string|null;starts_on:string|null;starts_at:string|null;ends_on:string|null;ends_at:string|null;status:Status;confirmation_code:string|null;notes:string|null};
export const blankReservation:ReservationForm={kind:'flight',title:'',provider:'',origin:'',destination:'',starts_on:'',starts_at:'',ends_on:'',ends_at:'',status:'planned',confirmation_code:'',notes:''};
function client(){if(!supabase)throw new Error('Connect Supabase first.');return supabase;}
export async function loadReservations(tripId:string,userId:string){
  const db=client();
  const trip=await db.from('trips').select('id,owner_id,destination,travel_window').eq('id',tripId).maybeSingle();
  if(trip.error)throw trip.error;if(!trip.data)return null;
  if(trip.data.owner_id!==userId){
    const member=await db.from('trip_members').select('user_id').eq('trip_id',tripId).eq('user_id',userId).maybeSingle();
    if(member.error)throw member.error;if(!member.data)return null;
  }
  const r=await db.from('trip_reservations').select('*').eq('trip_id',tripId).order('starts_on',{ascending:true,nullsFirst:false}).order('starts_at',{ascending:true,nullsFirst:false}).order('created_at',{ascending:true});
  if(r.error)throw r.error;
  return {trip:trip.data,isOwner:trip.data.owner_id===userId,reservations:(r.data??[]) as Reservation[]};
}
export type ReservationData=NonNullable<Awaited<ReturnType<typeof loadReservations>>>;
function date(value:string){
  const v=value.trim();if(!v)return null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000'))throw new Error('Use YYYY-MM-DD for dates.');
  const parsed=new Date(v+'T00:00:00Z');
  if(Number.isNaN(parsed.getTime())||parsed.toISOString().slice(0,10)!==v)throw new Error('Enter a valid calendar date.');
  return v;
}
function time(value:string,day:string|null){
  const v=value.trim();if(!v)return null;
  if(!day||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw new Error('Enter a date and a valid 24-hour time (HH:MM).');
  return v;
}
const optional=(v:string)=>v.trim()||null;
export function normalizeReservation(scope:Scope,form:ReservationForm){
  const title=form.title.trim();
  if(!title||title.length>150)throw new Error('Enter a reservation title (1–150 characters).');
  const starts_on=date(form.starts_on),ends_on=date(form.ends_on);
  const starts_at=time(form.starts_at,starts_on),ends_at=time(form.ends_at,ends_on);
  if(form.kind==='stay'&&starts_on&&ends_on&&ends_on<=starts_on)throw new Error('Check-out must be after check-in.');
  return {title,kind:form.kind,provider:optional(form.provider),origin:optional(form.origin),destination:optional(form.destination),starts_on,starts_at,ends_on,ends_at,status:form.status,confirmation_code:scope==='personal'?optional(form.confirmation_code):null,notes:optional(form.notes)};
}
export async function saveReservation(tripId:string,userId:string,scope:Scope,form:ReservationForm,id:string|null){
  const db=client(),values=normalizeReservation(scope,form);
  const r=id?await db.from('trip_reservations').update(values).eq('trip_id',tripId).eq('id',id).eq('scope',scope).select('id').single():await db.from('trip_reservations').insert({...values,trip_id:tripId,author_id:userId,scope});
  if(r.error)throw r.error;
}
export async function deleteReservation(tripId:string,id:string){
  const r=await client().from('trip_reservations').delete().eq('trip_id',tripId).eq('id',id).select('id').single();if(r.error)throw r.error;
}
export function reservationToForm(item:Reservation):ReservationForm{
  return {kind:item.kind,title:item.title,provider:item.provider??'',origin:item.origin??'',destination:item.destination??'',starts_on:item.starts_on??'',starts_at:item.starts_at?.slice(0,5)??'',ends_on:item.ends_on??'',ends_at:item.ends_at?.slice(0,5)??'',status:item.status,confirmation_code:item.confirmation_code??'',notes:item.notes??''};
}
