import { useEffect,useState } from 'react';
import { Platform,Share,Text,TextInput,View } from 'react-native';
import { createTripLink,getTripLink,inviteUrl,revokeTripLink } from '../lib/collaboration';
import { message } from '../lib/profiles';
import { useTheme } from './theme';
import { Button,useAppStyles } from './ui';
import { useLocale } from './locale';
export function TripShare({tripId}:{tripId:string}){
  const {t}=useLocale(),styles=useAppStyles(),{theme}=useTheme();
  const [token,setToken]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  useEffect(()=>{let active=true;void getTripLink(tripId).then(row=>{if(active&&row&&Date.parse(row.expires_at)>Date.now())setToken(row.token);}).catch(c=>{if(active)setError(message(c));});return()=>{active=false;};},[tripId]);
  async function change(revoke:boolean){
    setBusy(true);setError('');setNotice('');
    try{if(revoke){await revokeTripLink(tripId);setToken(null);}else setToken(await createTripLink(tripId));}
    catch(c){setError(message(c));}finally{setBusy(false);}
  }
  return <View style={{gap:8}}>
    <Text style={styles.label}>{t('Invitation link')}</Text>
    <Text style={styles.subtitle}>{t('Links expire in 7 days. Anyone with the link can request access, but you decide who joins.')}</Text>
    {token&&<><TextInput accessibilityLabel={t('Invitation link')} editable={false} selectTextOnFocus style={styles.input} value={inviteUrl(token)}/>
      <Button label={t('Share or copy link')} onPress={async()=>{try{const url=inviteUrl(token);if(Platform.OS==='web'&&navigator.clipboard){await navigator.clipboard.writeText(url);setNotice(t('Link copied.'));}else if(Platform.OS==='web'){setNotice(t('Select and copy the link above.'));}else await Share.share({message:url});}catch(c){setError(message(c));}}}/>
      <Button label={t('Revoke link')} disabled={busy} onPress={()=>change(true)}/></>}
    <Button label={t(token?'Replace link':'Create link')} disabled={busy} onPress={()=>change(false)}/>
    {notice?<Text style={styles.subtitle}>{notice}</Text>:null}
    {error?<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>:null}
  </View>;
}
