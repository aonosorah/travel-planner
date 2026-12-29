import { useLocale } from '../components/locale';
import { router } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../components/auth';
import { useTheme } from '../components/theme';
import CloudTrips from '../components/cloud-trips';
import LocalTrips from '../components/local-trips';
import { Button, Card, EmptyState, Heading, Screen, useAppStyles } from '../components/ui';

export default function Trips() {
  const {t}=useLocale();
  const { session, loading, configured } = useAuth();
  const {theme}=useTheme(),styles=useAppStyles();
  if (loading) return <Screen><Heading title={t('Trips')} subtitle={t('Your next adventure.')} /><EmptyState title={t('Loading your account')} description={t('Please wait a moment.')} /></Screen>;
  if (!session) return <Screen>
    <Heading title={t('Trips')} subtitle={t('Your next adventure.')} />
    <Card style={{gap:16}}>
      <View style={{width:58,height:58,borderRadius:18,backgroundColor:theme.accentSoft,justifyContent:'center',alignItems:'center'}}><Feather name="lock" size={26} color={theme.accent}/></View>
      <Text accessibilityRole="header" style={styles.cardTitle}>{t('Sign in to plan your trips')}</Text>
      <Text style={styles.subtitle}>{t('Create a free account or sign in to save your trips, invite friends and plan together.')}</Text>
      {configured?<Button label={t('Sign in or create an account')} onPress={()=>router.navigate('/profile')}/>:<Text style={styles.subtitle}>{t('Account service is not configured.')}</Text>}
    </Card>
  </Screen>;
  return <AccountTrips key={session.user.id} userId={session.user.id}/>;
}

function AccountTrips({userId}:{userId:string}){
  const [showLocal,setShowLocal]=useState(false);
  if(showLocal)return <LocalTrips onBack={()=>setShowLocal(false)}/>;
  return <CloudTrips userId={userId} onLocal={()=>setShowLocal(true)}/>;
}
