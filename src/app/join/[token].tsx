import { router,useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { useAuth } from '../../components/auth';
import AccountCard from '../../components/account-card';
import { Button,Card,Heading,Screen,useAppStyles } from '../../components/ui';
import { redeemTripLink,uuidPattern } from '../../lib/collaboration';
import { message } from '../../lib/profiles';
import { useTheme } from '../../components/theme';
import { useLocale } from '../../components/locale';

export default function Join(){
  const {token}=useLocalSearchParams<{token:string}>();
  const {session,loading}=useAuth(),styles=useAppStyles(),{theme}=useTheme(),{t}=useLocale();
  const [busy,setBusy]=useState(false),[result,setResult]=useState(''),[error,setError]=useState('');
  const valid=typeof token==='string'&&uuidPattern.test(token);
  async function join(){
    if(!valid||busy||!session)return;
    setBusy(true);setError('');
    try{const state=await redeemTripLink(token);setResult(state);}
    catch(cause){setError(message(cause));}finally{setBusy(false);}
  }
  return <Screen>
    <Heading title={t('Trip invitation')} subtitle={t('Request to join a shared adventure.')}/>
    {!valid?<Text style={styles.subtitle}>{t('Invalid invitation link.')}</Text>:loading?<Text style={styles.subtitle}>{t('Loading your account')}</Text>:!session?<><Text style={styles.subtitle}>{t('Sign in here to request access.')}</Text><AccountCard/></>:<Card>
      <Text style={styles.cardTitle}>{t('Join a trip')}</Text>
      <Text style={styles.subtitle}>{t('The organizer must approve your request before you can view the itinerary.')}</Text>
      {!result&&<Button label={t('Request access')} disabled={busy} onPress={join}/>}
      {result?<Text accessibilityRole="alert" style={{color:theme.accent}}>{t(result==='member'||result==='accepted'?'You are already a traveler.':result==='declined'?'Your previous request was declined.':'Request sent. Wait for organizer approval.')}</Text>:null}
      {error?<Text accessibilityRole="alert" style={{color:theme.danger}}>{error}</Text>:null}
    </Card>}
    <Button label={t('Back to trips')} onPress={()=>router.navigate('/trips')}/>
  </Screen>;
}
