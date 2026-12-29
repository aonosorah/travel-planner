import { createElement,useEffect,useMemo,useRef } from 'react';
import { View } from 'react-native';
import { decodeMapPick,mapHtml,type MapCanvasProps } from './map-html';
import { useAppLayout } from './ui';
import { useLocale } from './locale';
export function MapCanvas({pins,center,onPick,readOnly=false}:MapCanvasProps){
  const {locale}=useLocale();
  const frame=useRef<HTMLIFrameElement|null>(null);
  const html=useMemo(()=>mapHtml(pins,center,false,readOnly,locale==='pt-BR'),[pins,center,readOnly,locale]);
  useEffect(()=>{
    const onMessage=(event:MessageEvent)=>{
      if(event.source!==frame.current?.contentWindow)return;
      const point=decodeMapPick(event.data);if(point)onPick(point);
    };
    window.addEventListener('message',onMessage);
    return()=>window.removeEventListener('message',onMessage);
  },[onPick]);
  const {compact,height}=useAppLayout();
  return <View style={{height:Math.max(240,Math.min(compact?340:480,height*0.62)),borderRadius:14,overflow:'hidden'}}>
    {createElement('iframe',{ref:frame,title:'Interactive itinerary map',srcDoc:html,sandbox:'allow-scripts allow-popups allow-popups-to-escape-sandbox',referrerPolicy:'strict-origin-when-cross-origin',style:{width:'100%',height:'100%',border:0}})}
  </View>;
}
