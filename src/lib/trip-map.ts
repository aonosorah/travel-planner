import { supabase } from './supabase';
import { loadItinerary } from './itinerary';
export type Point={lat:number;lon:number};
export type MapPin=Point&{index:number};
export type MapItem={id:string;latitude:number|null;longitude:number|null};
export type City=Point&{id:number;name:string;country:string;region:string};
export function validPoint(lat:number,lon:number){return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=85.05112878&&Math.abs(lon)<=180;}
export function parsePoint(lat:string,lon:string){
  if(!lat.trim()||!lon.trim()||!/^[-+]?\d+(\.\d+)?$/.test(lat.trim())||!/^[-+]?\d+(\.\d+)?$/.test(lon.trim()))throw new Error('Enter both coordinates in decimal degrees.');
  const a=Number(lat),b=Number(lon);
  if(!validPoint(a,b))throw new Error('Latitude must be between −85.05 and 85.05 and longitude between −180 and 180.');
  return {lat:a,lon:b};
}
function client(){if(!supabase)throw new Error('Connect Supabase first.');return supabase;}
export async function loadTripMap(tripId:string,userId:string){
  const base=await loadItinerary(tripId,userId);if(!base)return null;
  const r=await client().from('itinerary_items').select('id,latitude,longitude').eq('trip_id',tripId);
  if(r.error)throw r.error;
  const coords=new Map((r.data??[]).map((i:MapItem)=>[i.id,i]));
  return {...base,items:base.items.map(item=>({...item,latitude:coords.get(item.id)?.latitude??null,longitude:coords.get(item.id)?.longitude??null}))};
}
export type TripMapData=NonNullable<Awaited<ReturnType<typeof loadTripMap>>>;
export async function savePin(tripId:string,id:string,point:Point|null){
  if(point&&!validPoint(point.lat,point.lon))throw new Error('Invalid map coordinates.');
  const r=await client().from('itinerary_items').update({latitude:point?.lat??null,longitude:point?.lon??null}).eq('id',id).eq('trip_id',tripId).select('id').single();if(r.error)throw r.error;
}
export async function searchCities(query:string):Promise<City[]>{
  const q=query.trim();
  if(q.length<2||q.length>100)throw new Error('Enter a city name (2–100 characters).');
  const r=await fetch('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(q)+'&count=6&language=en&format=json');
  if(!r.ok)throw new Error('City search unavailable. You can still pan the map or enter coordinates.');
  const result=await r.json() as {results?: {id:number;name:string;country?:string;admin1?:string;latitude:number;longitude:number}[]};
  return (Array.isArray(result.results)?result.results:[]).filter(c=>typeof c.id==='number'&&typeof c.name==='string'&&validPoint(c.latitude,c.longitude)).map(c=>({id:c.id,name:c.name,country:String(c.country??''),region:String(c.admin1??''),lat:c.latitude,lon:c.longitude}));
}
