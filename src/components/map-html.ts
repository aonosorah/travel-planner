import { validPoint,type MapPin,type Point } from '../lib/trip-map';
export type MapCanvasProps={pins:MapPin[];center:Point|null;onPick:(point:Point)=>void;readOnly?:boolean};
export function decodeMapPick(value:unknown):Point|null{
  try{
    const v=typeof value==='string'?JSON.parse(value):value;
    if(v?.type==='gachi-map-pick'&&typeof v.lat==='number'&&typeof v.lon==='number'&&validPoint(v.lat,v.lon))return {lat:v.lat,lon:v.lon};
  }catch{}
  return null;
}
export function mapHtml(pins:MapPin[],center:Point|null,native=false,readOnly=false,portuguese=false){
  const safe=pins.filter(p=>validPoint(p.lat,p.lon)&&Number.isInteger(p.index)).map(p=>({lat:p.lat,lon:p.lon,index:p.index}));
  const data=JSON.stringify({pins:safe,center:center&&validPoint(center.lat,center.lon)?center:null}).replace(/</g,'\\u003c');
  const strings=JSON.stringify(portuguese?{loading:'Carregando mapa…',unavailable:'Mapa indisponível no momento. Tente atualizar ou informe as coordenadas manualmente.',partial:'Alguns detalhes do mapa não carregaram.'}:{loading:'Loading map…',unavailable:'Map unavailable right now. Try refreshing or enter coordinates manually.',partial:'Some map details could not be loaded.'});
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src https://unpkg.com 'unsafe-inline'; style-src https://unpkg.com 'unsafe-inline'; img-src https://tiles.openfreemap.org data: blob:; connect-src https://tiles.openfreemap.org; worker-src blob:; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.css" integrity="sha384-Nq6PQ+9vJPvw7U/VfDELyrWoGQMsy0gi6QShhaSrGzkpF5KkM40csg2leky+YMTd" crossorigin="anonymous">
<script src="https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.js" integrity="sha384-GfxBM9x46BaAFxtCq39Fxir8fNZ4VDnwgfi6Kzi5/F1tAFsm0amuuV8kd+Pxzuf/" crossorigin="anonymous"></script>
<style>html,body,#map{height:100%;width:100%;margin:0}body{font:15px system-ui;background:#ece9e5}#map{position:absolute;inset:0}.number{box-sizing:border-box;background:#644c9e;color:white;border:2px solid white;border-radius:50%;width:29px;height:29px;display:flex;align-items:center;justify-content:center;font-weight:bold;box-shadow:0 2px 5px #0004}.draft{background:#fff7ed;color:#714747;border:2px solid #9c5353}#status{position:absolute;z-index:3;top:12px;left:12px;max-width:calc(100% - 80px);box-sizing:border-box;padding:10px 14px;border-radius:9px;background:#fff;color:#493953;box-shadow:0 2px 12px #0002;font-size:13px;pointer-events:none}#status[hidden]{display:none}#status[data-fatal=true]{top:50%;left:50%;transform:translate(-50%,-50%);width:280px;max-width:85%;text-align:center}</style></head><body><div id="map"></div><div id="status" role="status"></div><script>
const data=${data},strings=${strings};
const status=document.getElementById('status');status.textContent=strings.loading;
const show=(text,fatal=false)=>{status.hidden=false;status.textContent=text;status.dataset.fatal=String(fatal);};
let map,loaded=false,timeout;
try{
 if(typeof maplibregl==='undefined')throw new Error('Map library unavailable');
 map=new maplibregl.Map({container:'map',style:'https://tiles.openfreemap.org/styles/liberty',center:data.center?[data.center.lon,data.center.lat]:[0,20],zoom:data.center?11:1.5,maxZoom:19,scrollZoom:false,dragRotate:false,pitchWithRotate:false,attributionControl:false});
 map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
 map.addControl(new maplibregl.AttributionControl({compact:false}),'bottom-right');
 if(!data.center&&data.pins.length){
   const bounds=new maplibregl.LngLatBounds();
   data.pins.forEach(p=>bounds.extend([p.lon,p.lat]));
   map.fitBounds(bounds,{padding:34,maxZoom:14,duration:0});
 }
 data.pins.forEach(p=>{
   const el=document.createElement('div');el.className='number';el.textContent=String(p.index);
   new maplibregl.Marker({element:el}).setLngLat([p.lon,p.lat]).addTo(map);
 });
 let draft=null;
 if(!${readOnly})map.on('click',e=>{
   const lat=e.lngLat.lat,lon=((e.lngLat.lng+180)%360+360)%360-180;
   if(Math.abs(lat)>85.05112878)return;
   if(draft)draft.setLngLat([lon,lat]);else{const el=document.createElement('div');el.className='number draft';el.textContent='+';draft=new maplibregl.Marker({element:el}).setLngLat([lon,lat]).addTo(map);}
   const message=JSON.stringify({type:'gachi-map-pick',lat,lon});
   ${native?"window.ReactNativeWebView?.postMessage(message);":"window.parent.postMessage(message,'*');"}
 });
 timeout=setTimeout(()=>{if(!loaded)show(strings.unavailable,true);},15000);
 map.on('load',()=>{loaded=true;clearTimeout(timeout);status.hidden=true;});
 map.on('error',()=>show(loaded?strings.partial:strings.unavailable,!loaded));
 map.on('idle',()=>{if(loaded&&map.areTilesLoaded())status.hidden=true;});
}catch{clearTimeout(timeout);try{map?.remove();}catch{}show(strings.unavailable,true);}
</script></body></html>`;
}
