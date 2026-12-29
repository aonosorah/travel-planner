import { useLocale } from "../../components/locale";
import Feather from '@expo/vector-icons/Feather';
import { router,useFocusEffect,useLocalSearchParams } from 'expo-router';
import { useCallback,useState } from 'react';
import { Pressable,Text,TextInput,View } from 'react-native';
import { useAuth } from '../../components/auth';
import { useTheme } from '../../components/theme';
import { Button,Card,EmptyState,Heading,Screen,useAppStyles } from '../../components/ui';
import { SocialPassport } from '../../components/social-passport';
import { TravelerAvatar } from '../../components/traveler-avatar';
import { loadConnections } from '../../lib/friends';
import { blockUser,getTraveler,message,reportReasons,reportUser,type Traveler } from '../../lib/profiles';

export default function TravelerScreen(){
  const {t:tr}=useLocale();
  const {session}=useAuth();
  const {userId}=useLocalSearchParams<{userId:string}>();
  if(!session||typeof userId!=='string'||!/^[a-f0-9-]{36}$/i.test(userId))return <Screen><EmptyState title={tr("Profile unavailable")} description={tr("Sign in to see travelers.")}/><Button label={tr("Back to friends")} onPress={()=>router.navigate('/friends')}/></Screen>;
  return <TravelerDetail key={session.user.id+':'+userId} target={userId} self={session.user.id}/>;
}
function TravelerDetail({target,self}:{target:string;self:string}){
  const {t:tr}=useLocale();
  const {theme}=useTheme(),styles=useAppStyles();
  const [data,setData]=useState<Traveler|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [mode,setMode]=useState<'report'|'block'|null>(null),[reason,setReason]=useState<typeof reportReasons[number]|null>(null),[details,setDetails]=useState('');
  const [friend,setFriend]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  useFocusEffect(useCallback(()=>{
    let active=true;setLoading(true);setData(null);setFriend(false);setError('');
    if(target!==self)void loadConnections(self).then(({connections})=>{if(active)setFriend(connections.some(c=>c.person?.id===target&&c.friendship.status==='accepted'));}).catch(()=>{});
    void getTraveler(target).then(p=>{if(active)setData(p);}).catch(cause=>{if(active)setError(message(cause));}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[target,self]));
  async function submit(){
    if(busy||!data||target===self)return;
    setBusy(true);setError('');setNotice('');
    try{
      if(mode==='block'){await blockUser(self,target);router.replace('/friends');}
      if(mode==='report'&&reason){await reportUser(self,target,reason,details);setNotice('Report submitted for review.');setMode(null);setDetails('');setReason(null);}
    }catch(cause){setError(message(cause));}finally{setBusy(false);}
  }
  return <Screen>
    <Button label={tr("← Friends")} onPress={()=>router.navigate('/friends')}/>
    <Heading title={tr("Traveler profile")} subtitle={tr("Meet your next travel companion.")}/>
    {loading?<Text style={styles.subtitle}>{tr("Loading profile…")}</Text>:!data?<EmptyState title={tr("Profile unavailable")} description={tr("This traveler cannot be viewed.")}/>:<>
      <Card>
        <View style={{backgroundColor:theme.accentSoft,padding:24,borderRadius:theme.radius,alignItems:'center',gap:8}}>
          <TravelerAvatar name={data.display_name||data.username||'Traveler'} path={data.avatar_path} size={104}/>
          <Text style={[styles.cardTitle,{textAlign:'center'}]}>{data.display_name||data.username||'Traveler'}</Text>
          {data.username?<Text style={{color:theme.accent,fontWeight:'700'}}>@{data.username}</Text>:null}
          {data.travel_style?<Text style={styles.label}>{data.travel_style} {tr("traveler")}</Text>:null}
        </View>
        {data.bio?<Text style={[styles.subtitle,{color:theme.ink}]}>{data.bio}</Text>:null}
        {data.home_base?<View style={{flexDirection:'row',gap:10,alignItems:'center'}}><Feather name="map-pin" color={theme.accent} size={20}/><View style={{flex:1}}><Text style={styles.label}>{tr("Home base")}</Text><Text style={styles.subtitle}>{data.home_base}</Text></View></View>:null}
        {data.dream_destination?<View style={{flexDirection:'row',gap:10,alignItems:'center'}}><Feather name="compass" color={theme.accent} size={20}/><View style={{flex:1}}><Text style={styles.label}>{tr("Dream destination")}</Text><Text style={styles.subtitle}>{data.dream_destination}</Text></View></View>:null}
      </Card>
      {friend&&<Button label={tr('Send message')} onPress={()=>router.push({pathname:'/chat/[userId]',params:{userId:target}})}/>}
      <SocialPassport key={target+':'+self} target={target} self={self}/>
      {target===self?<Button label={tr("Edit my profile")} onPress={()=>router.navigate('/profile')}/>:<Card>
        <Text style={styles.cardTitle}>{tr("Safety")}</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
          <Button label={tr("Report traveler")} disabled={busy} onPress={()=>{setMode('report');setNotice('');}}/>
          <Pressable accessibilityRole="button" disabled={busy} onPress={()=>{setMode('block');setNotice('');}} style={{padding:14,borderWidth:1,borderRadius:12,borderColor:theme.border}}><Text style={{color:theme.danger,fontWeight:'700'}}>{tr("Block traveler")}</Text></Pressable>
        </View>
        {mode==='block'&&<>
          <Text style={styles.subtitle}>{tr("You will no longer see each other's profiles or connect directly. Friendship, pending requests and memberships in each other's trips will be removed. Trips owned by someone else may still be shared.")}</Text>
          <Button label={tr("Confirm block")} disabled={busy} onPress={submit}/>
          <Button label={tr("Cancel")} disabled={busy} onPress={()=>setMode(null)}/>
        </>}
        {mode==='report'&&<>
          <Text style={styles.label}>{tr("Why are you reporting this traveler?")}</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
            {reportReasons.map(r=><Pressable key={r} accessibilityRole="radio" accessibilityState={{checked:r===reason}} disabled={busy} onPress={()=>setReason(r)} style={{padding:12,borderRadius:18,backgroundColor:r===reason?theme.accentSoft:theme.background,borderWidth:1,borderColor:r===reason?theme.accent:theme.border}}><Text style={styles.label}>{r}</Text></Pressable>)}
          </View>
          <TextInput accessibilityLabel={tr("Report details")} multiline maxLength={1000} style={[styles.input,{minHeight:90,textAlignVertical:'top'}]} placeholder={tr("Optional details for the moderator")} placeholderTextColor={theme.muted} value={details} onChangeText={setDetails} editable={!busy}/>
          <Button label={tr("Submit report")} disabled={busy||!reason} onPress={submit}/>
          <Button label={tr("Cancel")} disabled={busy} onPress={()=>setMode(null)}/>
        </>}
      </Card>}
    </>}
    {error?<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>:null}
    {notice?<Text accessibilityRole="alert" style={{color:theme.accent}}>{notice}</Text>:null}
  </Screen>;
}
