import { supabase } from './supabase';

const bucket='gachi-trip-memories';
export const photoLimit=3*1024*1024;
export type AlbumTrip={id:string;owner_id:string;destination:string;travel_window:string|null};
export type Memory={id:string;trip_id:string;author_id:string;object_path:string;caption:string|null;created_at:string;url:string|null};
function client(){
  if(!supabase)throw new Error('Connect Supabase first.');
  return supabase;
}
export async function listAlbums(userId:string){
  const db=client();
  const [trips,membership]=await Promise.all([
    db.from('trips').select('id,owner_id,destination,travel_window').order('created_at',{ascending:false}),
    db.from('trip_members').select('trip_id').eq('user_id',userId),
  ]);
  if(trips.error)throw trips.error;
  if(membership.error)throw membership.error;
  const joined=new Set((membership.data??[]).map(m=>m.trip_id));
  return ((trips.data??[]) as AlbumTrip[]).filter(t=>t.owner_id===userId||joined.has(t.id));
}
export async function loadAlbum(tripId:string,userId:string){
  const db=client();
  const trip=(await listAlbums(userId)).find(t=>t.id===tripId);
  if(!trip)return null;
  const r=await db.from('trip_memories').select('id,trip_id,author_id,object_path,caption,created_at').eq('trip_id',tripId).order('created_at',{ascending:false});
  if(r.error)throw r.error;
  const rows=(r.data??[]) as Omit<Memory,'url'>[];
  const signed=new Map<string,string>();
  for(let i=0;i<rows.length;i+=50){
    const result=await db.storage.from(bucket).createSignedUrls(rows.slice(i,i+50).map(row=>row.object_path),600);
    if(result.error)throw result.error;
    for(const entry of result.data??[])if(entry.path&&entry.signedUrl&&!entry.error)signed.set(entry.path,entry.signedUrl);
  }
  return {trip,isOwner:trip.owner_id===userId,photos:rows.map(row=>({...row,url:signed.get(row.object_path)??null}))};
}
export type AlbumData=NonNullable<Awaited<ReturnType<typeof loadAlbum>>>;

export function decodePhoto(base64:string){
  if(base64.length>Math.ceil(photoLimit/3)*4+4)throw new Error('Choose a smaller image (maximum 3 MB).');
  const raw=atob(base64);
  if(raw.length>photoLimit)throw new Error('Choose a smaller image (maximum 3 MB).');
  const buf=new ArrayBuffer(raw.length),bytes=new Uint8Array(buf);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71;
  const webp=raw.slice(0,4)==='RIFF'&&raw.slice(8,12)==='WEBP';
  if(!jpeg&&!png&&!webp)throw new Error('Choose a JPEG, PNG or WebP photo.');
  return {buf,ext:jpeg?'jpg':png?'png':'webp',mime:jpeg?'image/jpeg':png?'image/png':'image/webp'};
}
export async function uploadMemory(tripId:string,userId:string,base64:string,caption:string){
  const db=client(), photo=decodePhoto(base64);
  const path=tripId+'/'+userId+'/'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'.'+photo.ext;
  const store=db.storage.from(bucket);
  const upload=await store.upload(path,photo.buf,{contentType:photo.mime,upsert:false});
  if(upload.error)throw upload.error;
  const record=await db.from('trip_memories').insert({trip_id:tripId,author_id:userId,object_path:path,caption:caption.trim()||null});
  if(record.error){await store.remove([path]);throw record.error;}
}
export async function editMemory(tripId:string,id:string,caption:string){
  const r=await client().from('trip_memories').update({caption:caption.trim()||null}).eq('trip_id',tripId).eq('id',id).select('id').single();
  if(r.error)throw r.error;
}
export async function deleteMemory(tripId:string,photo:Memory){
  const db=client();
  const removed=await db.storage.from(bucket).remove([photo.object_path]);
  if(removed.error)throw removed.error;
  const record=await db.from('trip_memories').delete().eq('trip_id',tripId).eq('id',photo.id).select('id').single();
  if(record.error)throw record.error;
}

export async function loadMemoryTimeline(userId:string){
  const trips=await listAlbums(userId);if(!trips.length)return [];
  const db=client(),rows:Omit<Memory,'url'>[]=[];
  for(let i=0;i<trips.length;i+=50){
    const r=await db.from('trip_memories').select('id,trip_id,author_id,object_path,caption,created_at').in('trip_id',trips.slice(i,i+50).map(t=>t.id)).order('created_at',{ascending:false}).limit(30);
    if(r.error)throw r.error;rows.push(...(r.data??[]) as Omit<Memory,'url'>[]);
  }
  const recent=rows.sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,30);
  if(!recent.length)return [];
  const signed=await db.storage.from(bucket).createSignedUrls(recent.map(r=>r.object_path),300);if(signed.error)throw signed.error;
  const urls=new Map((signed.data??[]).filter(r=>!r.error&&r.signedUrl).map(r=>[r.path,r.signedUrl]));
  return recent.map(r=>({...r,url:urls.get(r.object_path)??null,destination:trips.find(t=>t.id===r.trip_id)?.destination??''}));
}
