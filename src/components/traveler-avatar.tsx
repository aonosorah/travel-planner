import { useEffect,useState } from 'react';
import { Image,Text,View } from 'react-native';
import { useTheme } from './theme';
import { avatarUrl } from '../lib/profiles';

export function TravelerAvatar({name,path,size=80}:{name:string;path?:string|null;size?:number}){
  const {theme}=useTheme();
  const [photo,setPhoto]=useState<{path:string;url:string}|null>(null);
  useEffect(()=>{
    if(!path)return;
    let active=true;
    const load=()=>{void avatarUrl(path).then(url=>{if(active)setPhoto({path,url});}).catch(()=>{if(active)setPhoto(null);});};
    load();const timer=setInterval(load,240000);
    return()=>{active=false;clearInterval(timer);};
  },[path]);
  return <View style={{width:size,height:size,borderRadius:size/2,backgroundColor:theme.accentSoft,borderWidth:2,borderColor:theme.surface,overflow:'hidden',alignItems:'center',justifyContent:'center',flexShrink:0}}>
    {photo&&photo.path===path?<Image accessibilityLabel={name+' profile photo'} source={{uri:photo.url}} style={{width:'100%',height:'100%'}} onError={()=>setPhoto(null)}/>:<Text style={{color:theme.accent,fontSize:size*.37,fontWeight:'700'}}>{name.trim().charAt(0).toUpperCase()||'G'}</Text>}
  </View>;
}
