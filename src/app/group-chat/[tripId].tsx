import {router,useFocusEffect,useLocalSearchParams} from 'expo-router';
import {useCallback,useRef,useState,type ComponentRef} from 'react';
import {Platform,ScrollView,Text,TextInput,View,type TextInputKeyPressEvent} from 'react-native';
import {useAuth} from '../../components/auth';
import {useLocale} from '../../components/locale';
import {useTheme} from '../../components/theme';
import {Button,Card,EmptyState,Heading,Screen,useAppStyles} from '../../components/ui';
import {ChatActions,ChatComposerExtras,ChatContent,useChatExtras} from '../../components/chat-extras';
import {groupHistory,markGroupRead,removeChatPhoto,sendGroup,uploadChatPhoto,type ChatPost} from '../../lib/chat-extras';
import {tripTeam} from '../../lib/travel-together';
import {uuidPattern} from '../../lib/collaboration';
import {message} from '../../lib/profiles';
export default function GroupChat(){
  const {session}=useAuth(),{tripId}=useLocalSearchParams<{tripId:string}>(),{t}=useLocale();
  if(!session||typeof tripId!=='string'||!uuidPattern.test(tripId))return <Screen><EmptyState title={t('Conversation unavailable')} description={t('Only approved travelers can access these tools.')}/><Button label={t('Back to trips')} onPress={()=>router.navigate('/trips')}/></Screen>;
  return <Group key={session.user.id+tripId} tripId={tripId} self={session.user.id}/>;
}
function Group({tripId,self}:{tripId:string;self:string}){
  const {t,locale}=useLocale(),{theme}=useTheme(),styles=useAppStyles();
  const [team,setTeam]=useState<Awaited<ReturnType<typeof tripTeam>>>(null),[rows,setRows]=useState<ChatPost[]>([]),[draft,setDraft]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[older,setOlder]=useState(false);
  const focused=useRef(false),generation=useRef(0),request=useRef<number|null>(null),lock=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null),atBottom=useRef(true),first=useRef(true);
  const extras=useChatExtras('group',tripId,self,rows);
  const refresh=useCallback(async()=>{
    const v=generation.current;if(!focused.current||request.current===v)return;request.current=v;
    try{const [next,history]=await Promise.all([tripTeam(tripId,self),groupHistory(tripId)]);
      if(focused.current&&generation.current===v){setTeam(next);setRows(prev=>next?Array.from(new Map([...prev,...history].filter(row=>next.ids.includes(row.sender_id)&&(row.sender_id===self||next.people.has(row.sender_id))).map(row=>[row.id,row])).values()).sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id)):[]);if(first.current){setOlder(history.length===50);first.current=false;}setError('');if(next&&(Platform.OS!=='web'||!document.hidden))await markGroupRead(history,self);}
    }catch(c){if(focused.current&&generation.current===v){setTeam(null);setRows([]);setError(message(c));}}finally{if(request.current===v)request.current=null;if(focused.current&&generation.current===v)setLoading(false);}
  },[tripId,self]);
  useFocusEffect(useCallback(()=>{focused.current=true;generation.current++;setRows([]);setTeam(null);setLoading(true);setOlder(false);first.current=true;void refresh();const timer=setInterval(refresh,5000);const visible=()=>{if(!document.hidden)void refresh();};if(Platform.OS==='web')document.addEventListener('visibilitychange',visible);return()=>{focused.current=false;generation.current++;clearInterval(timer);if(Platform.OS==='web')document.removeEventListener('visibilitychange',visible);};},[refresh]));
  async function send(){if(!team||lock.current||(!draft.trim()&&!extras.photo))return;lock.current=true;setBusy(true);const v=generation.current;let path:string|null=null;try{if(extras.photo)path=await uploadChatPhoto('group',self,tripId,extras.photo.base64);await sendGroup(tripId,self,draft,extras.reply?.id??null,path);path=null;if(focused.current&&v===generation.current){setDraft('');extras.sent();atBottom.current=true;await refresh();scroll.current?.scrollToEnd({animated:true});}}catch(c){if(path)void removeChatPhoto(path);setError(message(c));}finally{lock.current=false;setBusy(false);}}
  async function loadOlder(){if(lock.current||!rows.length)return;lock.current=true;setBusy(true);const v=generation.current;try{const r=await groupHistory(tripId,rows[0]);if(focused.current&&v===generation.current){setRows(prev=>Array.from(new Map([...r,...prev].map(m=>[m.id,m])).values()).sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id)));setOlder(r.length===50);if(Platform.OS!=='web'||!document.hidden)await markGroupRead(r,self);}}catch(c){setError(message(c));}finally{lock.current=false;setBusy(false);}}
  const name=(id:string)=>id===self?t('You'):team?.people.get(id)?.display_name||team?.people.get(id)?.username||t('Traveler');
  const key=(event:TextInputKeyPressEvent)=>{const e=event.nativeEvent as unknown as KeyboardEvent;if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){event.preventDefault();if(!e.repeat)void send();}};
  return <Screen hideScrollbar><Button label={t('Back to trips')} onPress={()=>router.navigate('/trips')}/><Heading title={t('Trip group chat')} subtitle={team?.trip.destination??t('Plan together')}/>
    {error!==''&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
    {loading?<Text style={styles.subtitle}>{t('Please wait…')}</Text>:!team?<EmptyState title={t('Conversation unavailable')} description={t('Only approved travelers can access these tools.')}/>:<>
      <Card><Text style={styles.label}>{team.ids.length} {t('participants')}</Text><ScrollView ref={scroll} showsVerticalScrollIndicator={false} nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{maxHeight:460}} contentContainerStyle={{gap:12,paddingVertical:8}} onScroll={({nativeEvent:e})=>{atBottom.current=e.contentSize.height-e.layoutMeasurement.height-e.contentOffset.y<80;}} scrollEventThrottle={100} onContentSizeChange={()=>{if(atBottom.current)scroll.current?.scrollToEnd({animated:false});}}>
        {older&&<Button label={t('Load older messages')} disabled={busy} onPress={()=>void loadOlder()}/>}
        {!rows.length&&<Text style={styles.subtitle}>{t('Say hello and start planning your next adventure!')}</Text>}
        {rows.map(row=>{const own=row.sender_id===self;return <View key={row.id} style={{alignSelf:own?'flex-end':'flex-start',maxWidth:'90%',gap:4}}><Text style={styles.subtitle}>{name(row.sender_id)}</Text><View style={{backgroundColor:own?theme.accent:theme.background,padding:12,borderRadius:15,gap:5}}><ChatContent post={row} reply={rows.find(m=>m.id===row.reply_to)} own={own}/><Text style={{fontSize:11,color:own?theme.onAccent:theme.muted}}>{new Date(row.created_at).toLocaleString(locale,{dateStyle:'short',timeStyle:'short'})}</Text></View><ChatActions post={row} extras={extras} self={self}/></View>;})}
      </ScrollView></Card>
      <Card>{extras.typing.length>0&&<Text style={styles.subtitle}>{extras.typing.map(name).join(', ')} · {t('typing…')}</Text>}<ChatComposerExtras extras={extras} busy={busy}/><TextInput accessibilityLabel={t('Write a message')} style={[styles.input,{minHeight:66,maxHeight:144,textAlignVertical:'top'}]} multiline maxLength={2000} value={draft} editable={!busy} onChangeText={v=>{setDraft(v);extras.changed(v);}} onKeyPress={Platform.OS==='web'?key:undefined} placeholder={t('Write a message')} placeholderTextColor={theme.muted}/><Button label={t('Send message')} disabled={busy||(!draft.trim()&&!extras.photo)} onPress={()=>void send()}/></Card>
    </>}
  </Screen>;
}
