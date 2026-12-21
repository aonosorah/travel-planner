import { supabase } from './supabase';
import type { PublicProfile } from './friends';

export const categories=['documents','packing','transport','accommodation','essentials','other'] as const;
export type Category=typeof categories[number];
export type Scope='personal'|'shared';
export type ChecklistItem={id:string;trip_id:string;author_id:string;scope:Scope;title:string;category:Category;assigned_to:string|null;completed:boolean;created_at:string};
export type ChecklistForm={title:string;category:Category;assigned_to:string|null};
export const starter:Pick<ChecklistForm,'title'|'category'>[]=[
  {title:'Check passport or ID validity',category:'documents'},
  {title:'Check entry and visa requirements',category:'documents'},
  {title:'Save booking confirmations',category:'documents'},
  {title:'Plan how to get to the airport',category:'transport'},
  {title:'Confirm accommodation details',category:'accommodation'},
  {title:'Pack clothes and toiletries',category:'packing'},
  {title:'Pack chargers and adapters',category:'packing'},
  {title:'Prepare payment methods',category:'essentials'},
  {title:'Save emergency contacts',category:'essentials'},
];
function client(){if(!supabase)throw new Error('Connect Supabase first.');return supabase;}
export async function loadChecklist(tripId:string,userId:string){
  const db=client();
  const trip=await db.from('trips').select('id,owner_id,destination').eq('id',tripId).maybeSingle();
  if(trip.error)throw trip.error;if(!trip.data)return null;
  const members=await db.from('trip_members').select('user_id').eq('trip_id',tripId);
  if(members.error)throw members.error;
  const ids=[...new Set([trip.data.owner_id,...(members.data??[]).map(m=>m.user_id)])];
  if(!ids.includes(userId))return null;
  const items=await db.from('trip_checklist_items').select('*').eq('trip_id',tripId).order('created_at',{ascending:true});
  if(items.error)throw items.error;
  const people=new Map<string,PublicProfile>();
  for(let i=0;i<ids.length;i+=50){
    const r=await db.from('profiles').select('id,username,display_name').in('id',ids.slice(i,i+50));
    if(r.error)throw r.error;
    for(const p of r.data??[])people.set(p.id,p);
  }
  return {trip:trip.data,isOwner:trip.data.owner_id===userId,ids,people,items:(items.data??[]) as ChecklistItem[]};
}
export type ChecklistData=NonNullable<Awaited<ReturnType<typeof loadChecklist>>>;
export async function saveChecklist(tripId:string,userId:string,scope:Scope,form:ChecklistForm,id:string|null){
  const title=form.title.trim();
  if(!title||title.length>150)throw new Error('Enter a task title (1–150 characters).');
  const values={title,category:form.category,assigned_to:scope==='personal'?null:form.assigned_to};
  const db=client();
  const r=id?await db.from('trip_checklist_items').update(values).eq('id',id).eq('trip_id',tripId).eq('scope',scope).select('id').single():
  await db.from('trip_checklist_items').insert({...values,trip_id:tripId,author_id:userId,scope});
  if(r.error)throw r.error;
}
export async function addStarter(tripId:string,userId:string,existing:ChecklistItem[]){
  const titles=new Set(existing.filter(i=>i.scope==='personal').map(i=>i.title.trim().toLowerCase()));
  const rows=starter.filter(i=>!titles.has(i.title.toLowerCase())).map(i=>({...i,trip_id:tripId,author_id:userId,scope:'personal',assigned_to:null}));
  if(!rows.length)return;
  const r=await client().from('trip_checklist_items').insert(rows);if(r.error)throw r.error;
}
export async function setCompleted(id:string,completed:boolean){
  const r=await client().rpc('set_checklist_completed',{p_id:id,p_completed:completed});if(r.error)throw r.error;
}
export async function deleteChecklist(tripId:string,id:string){
  const r=await client().from('trip_checklist_items').delete().eq('trip_id',tripId).eq('id',id).select('id').single();if(r.error)throw r.error;
}
