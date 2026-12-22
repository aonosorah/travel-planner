import { useMemo } from 'react';
import { Linking,View } from 'react-native';
import { WebView } from 'react-native-webview';
import { decodeMapPick,mapHtml,type MapCanvasProps } from './map-html';
import { useAppLayout } from './ui';
export function MapCanvas({pins,center,onPick,readOnly=false}:MapCanvasProps){
  const source=useMemo(()=>({html:mapHtml(pins,center,true,readOnly)}),[pins,center,readOnly]);
  const {compact,height}=useAppLayout();
  return <View style={{height:Math.max(240,Math.min(compact?340:480,height*0.62)),borderRadius:14,overflow:'hidden'}}>
    <WebView source={source} originWhitelist={['*']} applicationNameForUserAgent="Gachi/0.1 (https://github.com/aonosorah/travel-planner)" cacheEnabled javaScriptEnabled scrollEnabled={false}
      onShouldStartLoadWithRequest={request=>{
        if(request.url==='about:blank'||request.url.startsWith('data:text/html'))return true;
        if(request.url==='https://www.openstreetmap.org/copyright')void Linking.openURL(request.url);
        return false;
      }}
      onMessage={event=>{const point=decodeMapPick(event.nativeEvent.data);if(point)onPick(point);}}
      allowFileAccess={false} allowUniversalAccessFromFileURLs={false} mixedContentMode="never"/>
  </View>;
}
