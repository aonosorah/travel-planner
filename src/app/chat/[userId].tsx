import Feather from '@expo/vector-icons/Feather';
import {router,useFocusEffect,useLocalSearchParams} from 'expo-router';
import {useCallback,useRef,useState,type ComponentRef} from 'react';
import {ActivityIndicator,Platform,Pressable,ScrollView,Text,TextInput,View,type TextInputKeyPressEvent} from 'react-native';
import {useAuth} from '../../components/auth';
import {useLocale} from '../../components/locale';
import {useTheme} from '../../components/theme';
import {TravelerAvatar} from '../../components/traveler-avatar';
import {Button,Card,EmptyState,Screen,useAppStyles} from '../../components/ui';
import {history,inbox,markRead,sendMessage,type Conversation,type DirectMessage} from '../../lib/direct-messages';
import {message} from '../../lib/profiles';
import {ChatActions,ChatContent,ChatComposerExtras,useChatExtras} from '../../components/chat-extras';
import {uploadChatPhoto,removeChatPhoto} from '../../lib/chat-extras';

export default function Chat(){
  const {session}=useAuth(),{userId}=useLocalSearchParams<{userId:string}>(),{t}=useLocale();
  if(!session||typeof userId!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(userId)||userId===session.user.id)return <Screen hideScrollbar><EmptyState title={t('Conversation unavailable')} description={t('Only accepted friends can exchange messages.')}/><Button label={t('Back to messages')} onPress={()=>router.navigate('/messages')}/></Screen>;
  return <Thread key={session.user.id+':'+userId} peer={userId} self={session.user.id}/>;
}
function Thread({peer,self}:{peer:string;self:string}){
  const {theme}=useTheme(),{t,locale}=useLocale(),styles=useAppStyles();
  const [person,setPerson]=useState<Conversation|null>(null),[rows,setRows]=useState<DirectMessage[]>([]),[older,setOlder]=useState<DirectMessage[]>([]);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[draft,setDraft]=useState(''),[sending,setSending]=useState(false),[paging,setPaging]=useState(false),[hasOlder,setHasOlder]=useState(false);
  const focused=useRef(false),generation=useRef(0),request=useRef<number|null>(null),lock=useRef(false),pageLock=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null),initial=useRef(true),atBottom=useRef(true);
  const refresh=useCallback(async()=>{
    if(!focused.current||request.current===generation.current)return;
    const version=generation.current;request.current=version;
    const live=()=>focused.current&&generation.current===version;
    try{
      const [friends,messages]=await Promise.all([inbox(peer),history(peer)]);
      if(!live())return;
      if(!friends.length){initial.current=true;setPerson(null);setRows([]);setOlder([]);setHasOlder(false);return;}
      setPerson(friends[0]);setRows(previous=>Array.from(new Map([...previous,...messages].map(m=>[m.id,m])).values()));if(initial.current){setHasOlder(messages.length===50);initial.current=false;}
      setError('');
      // An open conversation in a background browser tab is not being read.
      if(Platform.OS!=='web'||!document.hidden)await markRead(peer,messages,self);
    }catch(cause){if(live()){setError(message(cause));setPerson(null);setRows([]);setOlder([]);initial.current=true;}}
    finally{if(request.current===version)request.current=null;if(live())setLoading(false);}
  },[peer,self]);
  useFocusEffect(useCallback(()=>{
    focused.current=true;generation.current++;initial.current=true;atBottom.current=true;setLoading(true);setPerson(null);setRows([]);setOlder([]);setDraft('');void refresh();
    const timer=setInterval(refresh,5000);
    const onVisible=()=>{if(!document.hidden)void refresh();};
    if(Platform.OS==='web')document.addEventListener('visibilitychange',onVisible);
    return()=>{focused.current=false;generation.current++;clearInterval(timer);if(Platform.OS==='web')document.removeEventListener('visibilitychange',onVisible);};
  },[refresh]));
  const extras=useChatExtras('dm',peer,self,[...older,...rows]);
  async function send(){
    if(lock.current||!person||(!draft.trim()&&!extras.photo))return;
    lock.current=true;setSending(true);setError('');
    const version=generation.current;
    let path:string|null=null;
    try{if(extras.photo)path=await uploadChatPhoto('dm',self,peer,extras.photo.base64);await sendMessage(self,peer,draft,extras.reply?.id,path);extras.sent();path=null;if(focused.current&&version===generation.current){setDraft('');atBottom.current=true;await refresh();scroll.current?.scrollToEnd({animated:true});}}
    catch(cause){if(path)void removeChatPhoto(path);if(focused.current&&version===generation.current)setError(message(cause));}
    finally{lock.current=false;setSending(false);}
  }
  function handleComposerKey(event:TextInputKeyPressEvent){
    // React Native Web forwards the browser keyboard event to onKeyPress.
    // Native mobile keeps its multiline keyboard and explicit Send button.
    const key=event.nativeEvent as unknown as KeyboardEvent;
    if(key.key!=='Enter'||key.shiftKey||key.isComposing||key.keyCode===229)return;
    event.preventDefault();
    if(!key.repeat)void send();
  }
  const all=Array.from(new Map([...older,...rows].map(m=>[m.id,m])).values()).sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id));
  async function loadOlder(){
    if(pageLock.current||!all.length)return;
    pageLock.current=true;setPaging(true);
    const version=generation.current;
    try{const result=await history(peer,all[0]);if(focused.current&&version===generation.current){setOlder(previous=>[...previous,...result]);setHasOlder(result.length===50);await markRead(peer,result,self);}}
    catch(cause){if(focused.current&&version===generation.current)setError(message(cause));}
    finally{pageLock.current=false;setPaging(false);}
  }
  const name=person?.display_name||person?.username||t('Traveler');
  return <Screen hideScrollbar>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Back to messages')} onPress={()=>router.navigate('/messages')} style={{flexDirection:'row',alignItems:'center',gap:8,minHeight:44}}><Feather name="arrow-left" size={20} color={theme.accent}/><Text style={{color:theme.accent,fontWeight:'700'}}>{t('Back to messages')}</Text></Pressable>
    {loading?<ActivityIndicator color={theme.accent}/>:!person?<EmptyState title={t('Conversation unavailable')} description={t('Only accepted friends can exchange messages.')}/>:<>
      <Card>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Traveler profile')} onPress={()=>router.push({pathname:'/traveler/[userId]',params:{userId:peer}})} style={{flexDirection:'row',alignItems:'center',gap:12}}>
          <TravelerAvatar name={name} path={person.avatar_path} size={48}/><View style={{flex:1,minWidth:0}}><Text style={styles.cardTitle}>{name}</Text><Text style={styles.subtitle}>{person.username?'@'+person.username:t('Traveler')}</Text></View><Feather name="chevron-right" color={theme.muted} size={20}/>
        </Pressable>
        <ScrollView ref={scroll} showsVerticalScrollIndicator={false} nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{maxHeight:420}} contentContainerStyle={{gap:12,paddingVertical:4}} onScroll={({nativeEvent:e})=>{atBottom.current=e.contentSize.height-e.layoutMeasurement.height-e.contentOffset.y<80;}} scrollEventThrottle={100} onContentSizeChange={()=>{if(atBottom.current)scroll.current?.scrollToEnd({animated:false});}}>
        {hasOlder&&<Button label={t(paging?'Please wait…':'Load older messages')} disabled={paging} onPress={loadOlder}/>}
        {!all.length&&<Text style={[styles.subtitle,{textAlign:'center',paddingVertical:30}]}>{t('Say hello and start planning your next adventure!')}</Text>}
        {all.map((row,index)=>{
          const own=row.sender_id===self,date=new Date(row.created_at),day=date.toLocaleDateString(locale,{dateStyle:'medium'}),previous=all[index-1];
          return <View key={row.id} style={{gap:9}}>
            {(!previous||new Date(previous.created_at).toLocaleDateString(locale,{dateStyle:'medium'})!==day)&&<Text style={{textAlign:'center',color:theme.muted,fontSize:12}}>{day}</Text>}
            <View style={{alignSelf:own?'flex-end':'flex-start',maxWidth:'87%',minWidth:72,backgroundColor:own?theme.accent:theme.background,borderColor:own?theme.accent:theme.border,borderWidth:1,borderRadius:18,borderBottomRightRadius:own?5:18,borderBottomLeftRadius:own?18:5,paddingHorizontal:14,paddingVertical:10,gap:5}}>
              <ChatContent post={row} reply={all.find(m=>m.id===row.reply_to)} own={own}/>
              <Text style={{color:own?theme.onAccent:theme.muted,fontSize:10,alignSelf:'flex-end'}}>{date.toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'})}{own?' · '+t(row.read_at?'Read':'Sent'):''}</Text>
            </View>
            <View style={{alignSelf:own?'flex-end':'flex-start'}}><ChatActions post={row} extras={extras} self={self}/></View>
          </View>;
        })}
        </ScrollView>
      </Card>
      <Card>{extras.typing.length>0&&<Text style={styles.subtitle}>{name} {t('is typing…')}</Text>}<ChatComposerExtras extras={extras} busy={sending}/><TextInput accessibilityLabel={t('Write a message')} multiline maxLength={2000} value={draft} onChangeText={v=>{setDraft(v);extras.changed(v);}} onKeyPress={Platform.OS==='web'?handleComposerKey:undefined} editable={!sending} placeholder={t('Write a message')} placeholderTextColor={theme.muted} style={[styles.input,{minHeight:66,maxHeight:144,textAlignVertical:'top'}]}/><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12}}><Text style={styles.subtitle}>{draft.length}/2000</Text><Button label={t(sending?'Sending…':'Send message')} onPress={send} disabled={sending||(!draft.trim()&&!extras.photo)}/></View></Card>
    </>}
    {error?<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>:null}
  </Screen>;
}
