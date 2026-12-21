import { supabase } from './supabase';
export const categories=['ticket','voucher','insurance','receipt','other'] as const;
export type Category=typeof categories[number];
export const fileLimit=5*1024*1024;
const bucket='gachi-trip-documents';
export type TripDocument={id:string;trip_id:string;user_id:string;title:string;category:Category;object_path:string;mime_type:'application/pdf'|'image/jpeg'|'image/png';size_bytes:number;created_at:string};
export type SelectedDocument={buf:ArrayBuffer;ext:'pdf'|'jpg'|'png';mime:TripDocument['mime_type'];title:string};
function client(){if(!supabase)throw new Error('Connect Supabase first.');return supabase;}
export function inspectDocument(buf:ArrayBuffer,name:string):SelectedDocument{
  const b=new Uint8Array(buf);
  if(b.length===0||b.length>fileLimit)throw new Error('Choose a nonempty file no larger than 5 MB.');
  const pdf=b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70&&b[4]===45;
  const jpg=b[0]===255&&b[1]===216&&b[2]===255;
  const png=b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10;
  if(!pdf&&!jpg&&!png)throw new Error('Only PDF, JPEG and PNG files are supported.');
  return {buf,ext:pdf?'pdf':jpg?'jpg':'png',mime:pdf?'application/pdf':jpg?'image/jpeg':'image/png',title:name.replace(/\.(pdf|jpe?g|png)$/i,'').trim().slice(0,150)||'Travel document'};
}
export async function loadDocuments(tripId:string,userId:string){
  const db=client();
  const trip=await db.from('trips').select('id,owner_id,destination').eq('id',tripId).maybeSingle();
  if(trip.error)throw trip.error;
  if(!trip.data)return null;
  if(trip.data.owner_id!==userId){
    const member=await db.from('trip_members').select('user_id').eq('trip_id',tripId).eq('user_id',userId).maybeSingle();
    if(member.error)throw member.error;if(!member.data)return null;
  }
  const r=await db.from('trip_documents').select('*').eq('trip_id',tripId).eq('user_id',userId).order('created_at',{ascending:false});
  if(r.error)throw r.error;
  return {trip:trip.data,documents:(r.data??[]) as TripDocument[]};
}
export type DocumentData=NonNullable<Awaited<ReturnType<typeof loadDocuments>>>;
export async function uploadDocument(tripId:string,userId:string,file:SelectedDocument,title:string,category:Category){
  if(!title.trim()||title.trim().length>150)throw new Error('Enter a document title (1–150 characters).');
  const validated=inspectDocument(file.buf,title);
  const db=client(),store=db.storage.from(bucket);
  const path=userId+'/'+tripId+'/'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'.'+validated.ext;
  const upload=await store.upload(path,validated.buf,{contentType:validated.mime,upsert:false,cacheControl:'0'});
  if(upload.error)throw upload.error;
  const r=await db.from('trip_documents').insert({trip_id:tripId,user_id:userId,title:title.trim(),category,object_path:path,mime_type:validated.mime,size_bytes:validated.buf.byteLength});
  if(r.error){await store.remove([path]);throw r.error;}
}
export async function renameDocument(tripId:string,id:string,title:string,category:Category){
  if(!title.trim()||title.trim().length>150)throw new Error('Enter a document title (1–150 characters).');
  const r=await client().from('trip_documents').update({title:title.trim(),category}).eq('trip_id',tripId).eq('id',id).select('id').single();
  if(r.error)throw r.error;
}
export async function documentDownload(doc:TripDocument){
  const started=Date.now();
  const ext=doc.mime_type==='application/pdf'?'pdf':doc.mime_type==='image/png'?'png':'jpg';
  const {data,error}=await client().storage.from(bucket).createSignedUrl(doc.object_path,60,{download:'gachi-document.'+ext});
  if(error)throw error;if(!data?.signedUrl)throw new Error('Could not prepare download.');
  return {url:data.signedUrl,expires:started+55000};
}
export async function removeDocument(tripId:string,doc:TripDocument){
  const db=client();
  const deleted=await db.storage.from(bucket).remove([doc.object_path]);
  if(deleted.error)throw deleted.error;
  const r=await db.from('trip_documents').delete().eq('trip_id',tripId).eq('id',doc.id).select('id').single();if(r.error)throw r.error;
}
