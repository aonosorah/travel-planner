import {router,useFocusEffect,useLocalSearchParams} from 'expo-router';
import {useCallback,useRef,useState} from 'react';
import {Text,TextInput,View} from 'react-native';
import {useAuth} from '../../components/auth';
import {useLocale} from '../../components/locale';
import {useTheme} from '../../components/theme';
import {Button,Card,EmptyState,Heading,Screen,useAppStyles} from '../../components/ui';
import {uuidPattern} from '../../lib/collaboration';
import {closePoll,createPoll,daysUntil,loadPolls,pollKinds,setTripDates,votePoll,type PollKind} from '../../lib/travel-together';
import {message} from '../../lib/profiles';
export default function Together(){
  const {tripId}=useLocalSearchParams<{tripId:string}>(),{session}=useAuth(),{t}=useLocale();
  if(!session||typeof tripId!=='string'||!uuidPattern.test(tripId))return <Screen><EmptyState title={t('Trip unavailable')} description={t('Only approved travelers can access these tools.')}/><Button label={t('Back to trips')} onPress={()=>router.navigate('/trips')}/></Screen>;
  return <Planner key={session.user.id+tripId} tripId={tripId} self={session.user.id}/>;
}
function Planner({tripId,self}:{tripId:string;self:string}){
  const {t}=useLocale(),{theme}=useTheme(),styles=useAppStyles();
  const [data,setData]=useState<Awaited<ReturnType<typeof loadPolls>>>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [kind,setKind]=useState<PollKind>('destination'),[question,setQuestion]=useState(''),[options,setOptions]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState('');
  const generation=useRef(0),lock=useRef(false);
  const refresh=useCallback(async(init=false)=>{
    const version=++generation.current;
    try{const next=await loadPolls(tripId,self);if(version===generation.current){setData(next);if(init){setStart(next?.trip.starts_on??'');setEnd(next?.trip.ends_on??'');}}}
    catch(cause){if(version===generation.current){setData(null);setError(message(cause));}}
    finally{if(version===generation.current)setLoading(false);}
  },[tripId,self]);
  useFocusEffect(useCallback(()=>{setLoading(true);setError('');void refresh(true);return()=>{generation.current++;};},[refresh]));
  async function act(fn:()=>Promise<void>,after?:()=>void){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();after?.();await refresh();}catch(cause){setError(message(cause));}finally{lock.current=false;setBusy(false);}}
  const name=(id:string)=>id===self?t('You'):data?.people.get(id)?.display_name||data?.people.get(id)?.username||t('Traveler');
  const days=daysUntil(data?.trip.starts_on);
  return <Screen><Button label={t('Back to trips')} onPress={()=>router.navigate('/trips')}/><Heading title={t('Plan together')} subtitle={data?.trip.destination??t('Your next adventure.')}/>
    {error!==''&&<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>}
    {loading?<Text style={styles.subtitle}>{t('Please wait…')}</Text>:!data?<EmptyState title={t('Trip unavailable')} description={t('Only approved travelers can access these tools.')}/>:<>
      <Card><Text style={styles.cardTitle}>{t('Countdown')}</Text><Text style={{fontSize:34,fontWeight:'700',color:theme.accent}}>{days===null?t('Dates not decided'):days>0?days+' '+t('days to go'):days===0?t('Travel day!'):t('Trip started')}</Text>
        {data.trip.starts_on&&<Text style={styles.subtitle}>{data.trip.starts_on}{data.trip.ends_on?' — '+data.trip.ends_on:''}</Text>}
        {data.trip.owner_id===self&&<><Text style={styles.label}>{t('Departure date (YYYY-MM-DD)')}</Text><TextInput accessibilityLabel={t('Departure date (YYYY-MM-DD)')} style={styles.input} value={start} onChangeText={setStart} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={theme.muted}/><Text style={styles.label}>{t('Return date (optional)')}</Text><TextInput accessibilityLabel={t('Return date (optional)')} style={styles.input} value={end} onChangeText={setEnd} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={theme.muted}/><Button label={t('Save trip dates')} disabled={busy} onPress={()=>void act(()=>setTripDates(tripId,self,start,end))}/></>}
      </Card>
      <Button label={t('Trip group chat')} onPress={()=>router.push({pathname:'/group-chat/[tripId]',params:{tripId}})}/>
      <Card><Text style={styles.cardTitle}>{t('Create a poll')}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{pollKinds.map(k=><View key={k} style={{opacity:k===kind?1:.58}}><Button label={t(k)} disabled={busy} onPress={()=>setKind(k)}/></View>)}</View>
        <Text style={styles.subtitle}>{kind==='dates'?t('Enter candidate dates (YYYY-MM-DD), one per line. Each traveler can mark their availability.'):t('Enter two or more options, one per line.')}</Text>
        <TextInput accessibilityLabel={t('Poll question')} style={styles.input} value={question} onChangeText={setQuestion} maxLength={120} placeholder={t('Poll question')} placeholderTextColor={theme.muted}/>
        <TextInput accessibilityLabel={t('Poll options')} style={[styles.input,{minHeight:95,textAlignVertical:'top'}]} multiline value={options} onChangeText={setOptions} maxLength={1200} placeholder={kind==='dates'?'2028-04-12\n2028-04-19':t('Poll options')} placeholderTextColor={theme.muted}/>
        <Button label={t('Publish poll')} disabled={busy||!question.trim()||!options.trim()} onPress={()=>void act(()=>createPoll(tripId,self,kind,question,options),()=>{setQuestion('');setOptions('');})}/>
      </Card>
      <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Text style={styles.cardTitle}>{t('Trip polls')}</Text><Button label={t('Refresh')} disabled={busy} onPress={()=>void refresh()}/></View>
      {data.polls.map(p=><Card key={p.id}><Text style={styles.subtitle}>{t(p.kind)} · {name(p.author_id)}{p.closed?' · '+t('Closed'):''}</Text><Text style={styles.cardTitle}>{p.question}</Text>
        {p.options.map((option,index)=>{const votes=data.votes.filter(v=>v.poll_id===p.id&&v.option_index===index&&data.ids.includes(v.user_id)),mine=votes.find(v=>v.user_id===self),yes=votes.filter(v=>v.vote==='yes');return <View key={index} style={{padding:12,borderRadius:12,backgroundColor:theme.background,gap:8}}><Text style={styles.label}>{option}</Text><Text style={styles.subtitle}>{yes.length}/{data.ids.length} {t(p.kind==='dates'?'available':'in favor')}{p.kind==='dates'&&yes.length===data.ids.length?' · '+t('Everyone is available!'):''}</Text>
          {(['yes','maybe','no'] as const).map(v=>{const names=votes.filter(x=>x.vote===v).map(x=>name(x.user_id));return names.length?<Text key={v} style={styles.subtitle}>{t(v)}: {names.join(', ')}</Text>:null;})}
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{(['yes','maybe','no'] as const).map(v=><View key={v} style={{opacity:mine?.vote===v?1:.65}}><Button label={(mine?.vote===v?'✓ ':'')+t(v)} disabled={busy||p.closed} onPress={()=>void act(()=>votePoll(p.id,self,index,mine?.vote===v?null:v))}/></View>)}</View>
        </View>;})}
        {(p.author_id===self||data.trip.owner_id===self)&&<Button label={t(p.closed?'Reopen poll':'Close poll')} disabled={busy} onPress={()=>void act(()=>closePoll(p.id,!p.closed))}/>}
      </Card>)}
    </>}
  </Screen>;
}
