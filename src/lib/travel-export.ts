import type {ItineraryData} from './itinerary';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type OfflineTrip={id:string;destination:string;window:string|null;savedAt:string;items:{id:string;title:string;date:string|null;time:string|null;place:string|null}[]};
const key=(userId:string)=>'gachi:offline:v1:'+userId;
export function snapshot(data:ItineraryData):OfflineTrip{
  return {id:data.trip.id,destination:data.trip.destination,window:data.trip.travel_window,savedAt:new Date().toISOString(),items:data.items.filter(i=>i.status==='confirmed').map(i=>({id:i.id,title:i.title,date:i.activity_date,time:i.activity_time?.slice(0,5)??null,place:i.place}))};
}
export async function savedTrips(userId:string):Promise<OfflineTrip[]>{
  const raw=await AsyncStorage.getItem(key(userId));
  if(!raw)return [];
  const data:unknown=JSON.parse(raw);
  if(!Array.isArray(data))throw new Error('Offline copy unavailable.');
  return data as OfflineTrip[];
}
export async function saveOffline(userId:string,trip:OfflineTrip){
  const rows=await savedTrips(userId);
  await AsyncStorage.setItem(key(userId),JSON.stringify([trip,...rows.filter(r=>r.id!==trip.id)].slice(0,30)));
}
export async function removeOffline(userId:string,id:string){
  await AsyncStorage.setItem(key(userId),JSON.stringify((await savedTrips(userId)).filter(r=>r.id!==id)));
}
export async function clearOffline(userId:string){await AsyncStorage.removeItem(key(userId));}
export function escapeHtml(value:string){return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));}
export function itineraryHtml(trip:OfflineTrip,locale='en'){
  const pt=locale==='pt-BR',h=escapeHtml;
  return '<!doctype html><html lang="'+locale+'"><head><meta charset="utf-8"><title>'+h(trip.destination)+'</title><style>body{font:15px system-ui,sans-serif;color:#292339;margin:36px}h1{font-size:34px;margin:10px 0}header{border-bottom:3px solid #713da5;padding-bottom:18px}small{color:#6d6179}article{break-inside:avoid;border-bottom:1px solid #ddd;padding:12px 0}h2{font-size:17px;margin:4px 0}p{margin:3px 0} @page{margin:16mm}</style></head><body><header><strong style="color:#713da5">gachi.</strong><h1>'+h(trip.destination)+'</h1><p>'+h(trip.window??'')+'</p><small>'+(pt?'Roteiro confirmado':'Confirmed itinerary')+'</small></header>'+trip.items.map(i=>'<article><small>'+h([i.date??(pt?'Sem data':'No date'),i.time??''].filter(Boolean).join(' · '))+'</small><h2>'+h(i.title)+'</h2><p>'+h(i.place??'')+'</p></article>').join('')+'</body></html>';
}
function icsEscape(v:string){return v.replace(/\\/g,'\\\\').replace(/\r?\n|\r/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');}
function fold(line:string){
  const enc=new TextEncoder();let result='',segment='';
  for(const ch of line){if(enc.encode(segment+ch).length>73){result+=segment+'\r\n';segment=' ';}segment+=ch;}
  return result+segment;
}
export function itineraryIcs(trip:OfflineTrip){
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Gachi//Travel itinerary//EN','CALSCALE:GREGORIAN'];
  for(const item of trip.items){
    if(!item.date)continue;
    const date=item.date.replace(/-/g,'');
    lines.push('BEGIN:VEVENT','UID:'+item.id+'@gachi','DTSTAMP:'+stamp,
      item.time?'DTSTART:'+date+'T'+item.time.replace(':','')+'00':'DTSTART;VALUE=DATE:'+date,
      'SUMMARY:'+icsEscape(item.title),'LOCATION:'+icsEscape(item.place??trip.destination),'END:VEVENT');
  }
  lines.push('END:VCALENDAR');return lines.map(fold).join('\r\n')+'\r\n';
}
