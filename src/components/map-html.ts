import { validPoint,type MapPin,type Point } from '../lib/trip-map';
export type MapCanvasProps={pins:MapPin[];center:Point|null;onPick:(point:Point)=>void;readOnly?:boolean};
export function decodeMapPick(value:unknown):Point|null{
  try{
    const v=typeof value==='string'?JSON.parse(value):value;
    if(v?.type==='gachi-map-pick'&&typeof v.lat==='number'&&typeof v.lon==='number'&&validPoint(v.lat,v.lon))return {lat:v.lat,lon:v.lon};
  }catch{}
  return null;
}
export function mapHtml(pins:MapPin[],center:Point|null,native=false,readOnly=false){
  const safe=pins.filter(p=>validPoint(p.lat,p.lon)&&Number.isInteger(p.index)).map(p=>({lat:p.lat,lon:p.lon,index:p.index}));
  const data=JSON.stringify({pins:safe,center:center&&validPoint(center.lat,center.lon)?center:null}).replace(/</g,'\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src https://unpkg.com 'unsafe-inline'; style-src https://unpkg.com 'unsafe-inline'; img-src https://tile.openstreetmap.org data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script>
<style>html,body,#map{height:100%;width:100%;margin:0}body{font:15px system-ui;background:#ece9e5}#map{display:flex;align-items:center;justify-content:center}.number{background:#644c9e;color:white;border:2px solid white;border-radius:50%;width:29px;height:29px;display:flex;align-items:center;justify-content:center;font-weight:bold;box-shadow:0 2px 5px #0004}.draft{background:#fff7ed;color:#714747;border:2px solid #9c5353}.leaflet-container{font-family:system-ui}</style></head><body><div id="map">Loading map…</div><script>
const data=${data};
if(typeof L==='undefined'){document.getElementById('map').textContent='Map unavailable. Enter coordinates manually or try again.';}else{
 const root=document.getElementById('map');root.textContent='';root.style.display='block';
 const map=L.map('map',{scrollWheelZoom:false,worldCopyJump:true,attributionControl:true,maxZoom:19});
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'}).addTo(map);
 map.attributionControl.setPrefix('Leaflet');
 if(data.center)map.setView([data.center.lat,data.center.lon],12);
 else if(data.pins.length)map.fitBounds(data.pins.map(p=>[p.lat,p.lon]),{padding:[28,28],maxZoom:14});
 else map.setView([20,0],2);
 data.pins.forEach(p=>{
   const el=document.createElement('div');el.className='number';el.textContent=String(p.index);
   L.marker([p.lat,p.lon],{icon:L.divIcon({className:'',html:el,iconSize:[29,29],iconAnchor:[14,14]})}).addTo(map);
 });
 let draft=null;
 if(!${readOnly})map.on('click',e=>{
   const lat=e.latlng.lat,lon=((e.latlng.lng+180)%360+360)%360-180;
   if(Math.abs(lat)>85.05112878)return;
   if(draft)draft.setLatLng([lat,lon]);else{const el=document.createElement('div');el.className='number draft';el.textContent='+';draft=L.marker([lat,lon],{icon:L.divIcon({className:'',html:el,iconSize:[29,29],iconAnchor:[14,14]})}).addTo(map);}
   const message=JSON.stringify({type:'gachi-map-pick',lat,lon});
   ${native?"window.ReactNativeWebView?.postMessage(message);":"window.parent.postMessage(message,'*');"}
 });
}
</script></body></html>`;
}
