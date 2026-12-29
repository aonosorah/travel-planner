import {useCallback,useEffect,useRef,useState} from 'react';
import {useFocusEffect} from 'expo-router';
import {Image,Linking,Pressable,Text,View} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Feather from '@expo/vector-icons/Feather';
import {chatPhotoUrl,emojis,loadReactions,setTyping,toggleReaction,typingUsers,type ChatKind,type ChatPost,type ChatReaction} from '../lib/chat-extras';
import {useLocale} from './locale';
import {useTheme} from './theme';
import {Button,useAppStyles} from './ui';
import {message} from '../lib/profiles';

export function useChatExtras(kind:ChatKind,target:string,self:string,rows:ChatPost[]){
  const [reactions,setReactions]=useState<ChatReaction[]>([]),[typing,setTypers]=useState<string[]>([]);
  const [reply,setReply]=useState<ChatPost|null>(null),[photo,setPhoto]=useState<{base64:string;uri:string}|null>(null),[error,setError]=useState('');
  const ids=useRef<string[]>([]),lastTyping=useRef(0),active=useRef(false),version=useRef(0),request=useRef(false),typingQueue=useRef(Promise.resolve());
  useEffect(()=>{ids.current=rows.map(r=>r.id).slice(-100);},[rows]);
  const refresh=useCallback(async()=>{
    if(!active.current||request.current)return;request.current=true;const v=version.current;
    try{const [r,p]=await Promise.all([loadReactions(kind,ids.current),typingUsers(kind,target,self)]);if(active.current&&v===version.current){setReactions(r);setTypers(p);}}catch{/* Old schema or temporarily disconnected: basic chat still works. */}finally{request.current=false;}
  },[kind,target,self]);
  const signal=useCallback((value:boolean)=>{typingQueue.current=typingQueue.current.catch(()=>{}).then(()=>setTyping(kind,target,self,value)).catch(()=>{});},[kind,target,self]);
  useFocusEffect(useCallback(()=>{active.current=true;version.current++;void refresh();const timer=setInterval(refresh,3000);return()=>{active.current=false;version.current++;clearInterval(timer);signal(false);setReply(null);setPhoto(null);setTypers([]);setReactions([]);};},[refresh,signal]));
  function changed(text:string){if(!text.trim()){signal(false);lastTyping.current=0;}else if(Date.now()-lastTyping.current>2500){lastTyping.current=Date.now();signal(true);}}
  function sent(){signal(false);lastTyping.current=0;setReply(null);setPhoto(null);}
  async function pick(){setError('');try{const p=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],base64:true,quality:.7,allowsMultipleSelection:false,exif:false});if(active.current&&!p.canceled&&p.assets[0].base64){setPhoto({base64:p.assets[0].base64,uri:p.assets[0].uri});}}catch(c){setError(message(c));}}
  async function react(id:string,emoji:string){setError('');try{await toggleReaction(kind,id,self,emoji,reactions.some(r=>r.message_id===id&&r.user_id===self&&r.emoji===emoji));await refresh();}catch(c){setError(message(c));}}
  return {reactions,typing,reply,setReply,photo,setPhoto,error,changed,sent,pick,react};
}
export type Extras=ReturnType<typeof useChatExtras>;
export function ChatContent({post,reply,own}:{post:ChatPost;reply?:ChatPost;own:boolean}){
  const {theme}=useTheme(),{t}=useLocale(),[signed,setSigned]=useState<{path:string;url:string}|null>(null);
  const url=signed?.path===post.image_path?signed?.url:null;
  useEffect(()=>{let active=true;const path=post.image_path;if(!path)return;const load=()=>void chatPhotoUrl(path).then(v=>{if(active)setSigned({path,url:v});}).catch(()=>{if(active)setSigned(null);});load();const timer=setInterval(load,240000);return()=>{active=false;clearInterval(timer);};},[post.image_path]);
  const color=own?theme.onAccent:theme.ink;
  const links=post.body.split(/(https?:\/\/[^\s<>"']+)/gi);
  return <View style={{gap:7}}>
    {post.reply_to&&<View style={{borderLeftWidth:3,borderLeftColor:color,paddingLeft:8,opacity:.82}}><Text numberOfLines={2} style={{color,fontSize:12}}>{reply?.body??t('Earlier message')}</Text></View>}
    {post.image_path&&(url?<Image accessibilityLabel={t('Shared photo')} source={{uri:url}} resizeMode="contain" style={{width:220,maxWidth:'100%',height:180,borderRadius:10}}/>:<Text style={{color}}>{t('Photo unavailable')}</Text>)}
    {post.body!=='📷'&&<Text selectable style={{color,fontSize:15,lineHeight:22}}>{links.map((part,i)=>/^https?:\/\//i.test(part)?<Text key={i} accessibilityRole="link" style={{textDecorationLine:'underline',color}} onPress={()=>void Linking.openURL(part).catch(()=>{})}>{part}</Text>:part)}</Text>}
  </View>;
}
export function ChatActions({post,extras,self}:{post:ChatPost;extras:Extras;self:string}){
  const {theme}=useTheme(),{t}=useLocale(),[expanded,setExpanded]=useState(false);
  const reactions=extras.reactions.filter(r=>r.message_id===post.id);
  return <View style={{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'}}>
    <Pressable accessibilityRole="button" onPress={()=>extras.setReply(post)} style={{padding:5}}><Text style={{fontSize:12,color:theme.accent}}>{t('Reply')}</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={t('React')} onPress={()=>setExpanded(x=>!x)} style={{padding:5}}><Text style={{fontSize:12,color:theme.accent}}>{t('React')}</Text></Pressable>
    {emojis.filter(e=>expanded||reactions.some(r=>r.emoji===e)).map(emoji=><Pressable accessibilityRole="button" accessibilityLabel={t('React')+' '+emoji} key={emoji} onPress={()=>void extras.react(post.id,emoji)} style={{padding:5,borderRadius:10,backgroundColor:reactions.some(r=>r.emoji===emoji&&r.user_id===self)?theme.accentSoft:theme.surface}}><Text style={{color:theme.ink}}>{emoji}{reactions.filter(r=>r.emoji===emoji).length||''}</Text></Pressable>)}
  </View>;
}
export function ChatComposerExtras({extras,busy}:{extras:Extras;busy:boolean}){
  const {t}=useLocale(),styles=useAppStyles(),{theme}=useTheme();
  return <View style={{gap:8}}>
    {extras.reply&&<View style={{backgroundColor:theme.accentSoft,padding:10,borderRadius:10,gap:6}}><Text style={styles.label}>{t('Replying to')}</Text><Text numberOfLines={2} style={styles.subtitle}>{extras.reply.body}</Text><Button label={t('Cancel reply')} disabled={busy} onPress={()=>extras.setReply(null)}/></View>}
    {extras.photo&&<View style={{gap:7}}><Image source={{uri:extras.photo.uri}} style={{width:110,height:90,borderRadius:10}} resizeMode="cover"/><Button label={t('Remove photo')} disabled={busy} onPress={()=>extras.setPhoto(null)}/></View>}
    <Pressable accessibilityRole="button" accessibilityLabel={t('Attach photo')} disabled={busy} onPress={()=>void extras.pick()} style={{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:7,minHeight:44,paddingHorizontal:11,borderRadius:12,borderWidth:1,borderColor:theme.border,opacity:busy?.5:1}}><Feather name="image" size={18} color={theme.accent}/><Text style={{color:theme.accent,fontWeight:'700'}}>{t('Attach photo')}</Text></Pressable>
    {extras.error!==''&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{extras.error}</Text>}
  </View>;
}
