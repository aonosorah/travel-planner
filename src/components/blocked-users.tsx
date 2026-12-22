import { useLocale } from "./locale";
import { useFocusEffect } from 'expo-router';
import { useCallback,useState } from 'react';
import { Text,View } from 'react-native';
import { blockedUsers,unblockUser,message } from '../lib/profiles';
import { Button,Card,useAppStyles } from './ui';
import { useTheme } from './theme';

export function BlockedUsers({userId}:{userId:string}){
  const {t:tr}=useLocale();
  const styles=useAppStyles(),{theme}=useTheme();
  const [people,setPeople]=useState<Awaited<ReturnType<typeof blockedUsers>>>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const refresh=useCallback(async()=>{try{setPeople(await blockedUsers());setError('');}catch(cause){setError(message(cause));}},[]);
  useFocusEffect(useCallback(()=>{void refresh();},[refresh]));
  return <Card>
    <Text style={styles.cardTitle}>{tr("Blocked travelers")}</Text>
    <Text style={styles.subtitle}>{tr("Blocking stops direct connections and removes mutual trip memberships. You may still share trips organized by someone else.")}</Text>
    {!people.length&&!error&&<Text style={styles.subtitle}>{tr("No blocked travelers.")}</Text>}
    {people.map(p=><View key={p.id} style={{gap:8,paddingTop:10,borderTopWidth:1,borderColor:theme.border}}>
      <Text style={styles.label}>{p.display_name||p.username||'Traveler'} {p.username?'· @'+p.username:''}</Text>
      <Button label={tr("Unblock")} disabled={busy} onPress={async()=>{setBusy(true);try{await unblockUser(userId,p.id);await refresh();}catch(cause){setError(message(cause));}finally{setBusy(false);}}}/>
    </View>)}
    {error?<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>:null}
  </Card>;
}
