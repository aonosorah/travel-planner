import { useLocale } from "./locale";
import { useState } from 'react';
import { Pressable,Text,TextInput,View } from 'react-native';
import { useAuth } from './auth';
import { useTheme } from './theme';
import { Button,Card,useAppStyles } from './ui';
import { supabase } from '../lib/supabase';
import { disableDevicePush } from '../lib/push-device';
import { clearOffline } from '../lib/travel-export';
import { message } from '../lib/profiles';

export function AccountSecurity(){
  const {t:tr}=useLocale();
  const {session}=useAuth(),{theme}=useTheme(),styles=useAppStyles();
  const [mode,setMode]=useState<'password'|'delete'|null>(null);
  const [current,setCurrent]=useState(''),[next,setNext]=useState(''),[repeat,setRepeat]=useState(''),[confirm,setConfirm]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  function switchMode(value:typeof mode){setMode(value);setCurrent('');setNext('');setRepeat('');setConfirm('');setError('');setNotice('');}
  async function submit(){
    if(!supabase||!session?.user.email||busy||!current)return;
    const deleting=mode==='delete';
    if(deleting?confirm!=='DELETE':next.length<8||next!==repeat)return;
    setBusy(true);setError('');setNotice('');
    try{
      if(deleting){
        const {data,error}=await supabase.functions.invoke('delete-account',{body:{password:current,confirmation:confirm}});
        if(error){
          let detail='Account deletion is unavailable or could not finish. Please retry.';
          if('context' in error&&error.context instanceof Response){
            const payload=await error.context.json().catch(()=>null);
            if(typeof payload?.error==='string')detail=payload.error;
          }
          throw new Error(detail);
        }
        if(data?.deleted!==true)throw new Error('Account deletion was not confirmed.');
        await clearOffline(session.user.id).catch(()=>{});
        await supabase.auth.signOut({scope:'local'});
      }else{
        const proof=await supabase.auth.signInWithPassword({email:session.user.email,password:current});
        if(proof.error)throw new Error('Current password is incorrect or could not be verified.');
        const result=await supabase.auth.updateUser({password:next});
        if(result.error)throw result.error;
        switchMode(null);setNotice('Your password has been changed.');
      }
    }catch(cause){setError(message(cause));}
    finally{setBusy(false);setCurrent('');}
  }
  if(!session)return null;
  return <Card>
    <Text style={styles.cardTitle}>{tr("Account & security")}</Text>
    <Text style={styles.subtitle}>{session.user.email}</Text>
    <Button label={tr("Change password")} disabled={busy} onPress={()=>switchMode(mode==='password'?null:'password')}/>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>switchMode(mode==='delete'?null:'delete')} style={{padding:12,borderWidth:1,borderColor:theme.border,borderRadius:12}}>
      <Text style={{color:theme.danger,fontWeight:'700',textAlign:'center'}}>{tr("Delete account")}</Text>
    </Pressable>
    {mode&&<View style={{gap:12,borderTopWidth:1,borderColor:theme.border,paddingTop:14}}>
      {mode==='delete'&&<Text style={{color:theme.danger,lineHeight:21}}>{tr("This permanently removes your account, your owned trips (including shared content and files), your uploads, friends and personal data. Other members’ shared records may remain without your identity. Local guest drafts on this device are separate. This cannot be undone.")}</Text>}
      <Text style={styles.label}>{tr("Current password")}</Text>
      <TextInput accessibilityLabel={tr("Current password")} style={styles.input} secureTextEntry autoCapitalize="none" autoComplete="current-password" value={current} onChangeText={setCurrent} editable={!busy}/>
      {mode==='password'?<>
        <Text style={styles.label}>{tr("New password (8+ characters)")}</Text>
        <TextInput accessibilityLabel={tr("New password")} style={styles.input} secureTextEntry autoComplete="new-password" value={next} onChangeText={setNext} editable={!busy}/>
        <Text style={styles.label}>{tr("Confirm new password")}</Text>
        <TextInput accessibilityLabel={tr("Confirm new password")} style={styles.input} secureTextEntry value={repeat} onChangeText={setRepeat} editable={!busy}/>
        {repeat!==''&&next!==repeat&&<Text style={{color:theme.danger}}>{tr("Passwords do not match.")}</Text>}
      </>:<>
        <Text style={styles.label}>{tr("Type DELETE to confirm")}</Text>
        <TextInput accessibilityLabel={tr("Delete confirmation")} style={styles.input} autoCapitalize="characters" autoCorrect={false} value={confirm} onChangeText={setConfirm} editable={!busy}/>
      </>}
      <Button label={busy?tr("Please wait…"):mode==='delete'?tr("Permanently delete account"):tr("Update password")} onPress={submit} disabled={busy||!current||(mode==='delete'?confirm!=='DELETE':next.length<8||next!==repeat)}/>
      <Button label={tr("Cancel")} disabled={busy} onPress={()=>switchMode(null)}/>
    </View>}
    {error?<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>:null}
    {notice?<Text accessibilityRole="alert" style={{color:theme.accent}}>{notice}</Text>:null}
    <Button label={tr("Sign out")} disabled={busy} onPress={async()=>{try{await disableDevicePush();}catch{setError('Could not disable push on this device. Try signing out again.');return;}const result=await supabase?.auth.signOut({scope:'local'});if(result?.error)setError(result.error.message);}}/>
  </Card>;
}
