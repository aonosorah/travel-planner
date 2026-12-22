import {useEffect,useState} from 'react';
import {Text} from 'react-native';
import {useLocale} from './locale';
import {Button,Card,useAppStyles} from './ui';
import {nativePushAvailable,enableDevicePush,disableDevicePush,devicePushEnabled} from '../lib/push-device';
import {message} from '../lib/profiles';
import {useTheme} from './theme';
export function PushSettings(){
  const {t:tr}=useLocale();
  const {t}=useLocale(),styles=useAppStyles(),{theme}=useTheme();
  const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  useEffect(()=>{let active=true;void devicePushEnabled().then(v=>{if(active)setEnabled(v);}).catch(()=>{});return()=>{active=false;};},[]);
  async function change(){setBusy(true);setError('');setNotice('');try{if(enabled){await disableDevicePush();setEnabled(false);setNotice(t('Push notifications disabled.'));}else{await enableDevicePush();setEnabled(true);setNotice(t('Push notifications enabled on this device.'));}}catch(c){setError(message(c));}finally{setBusy(false);}}
  return <Card>
    <Text style={styles.cardTitle}>{t('Push notifications')}</Text>
    {!nativePushAvailable?<Text style={styles.subtitle}>{t('Push requires a configured native development or store build.')}</Text>:<Button label={enabled?tr("Disable push notifications"):tr("Enable push notifications")} disabled={busy} onPress={change}/>}
    {notice?<Text style={styles.subtitle}>{notice}</Text>:null}{error?<Text style={{color:theme.danger}}>{error}</Text>:null}
  </Card>;
}
