import { router } from 'expo-router';
import { useLocale } from '../components/locale';
import { PushSettings } from '../components/push-settings';
import Feather from '@expo/vector-icons/Feather';
import { Pressable, Text, View } from 'react-native';
import { getTheme, themes, useTheme } from '../components/theme';
import { Button, Card, Heading, ResponsiveGrid, Screen, useAppLayout, useAppStyles } from '../components/ui';
import AccountCard from '../components/account-card';
import { AccountSecurity } from '../components/account-security';
import { BlockedUsers } from '../components/blocked-users';
import { useAuth } from '../components/auth';

export default function Profile() {
  const {t:tr}=useLocale();
  const { theme, selectTheme, intensity, selectIntensity, ready, error } = useTheme();
  const styles = useAppStyles();
  const {session}=useAuth();
  const {locale,selectLocale,ready:localeReady,t}=useLocale();
  const {wide} = useAppLayout();
  return <Screen>
    <Heading title={tr("Profile")} subtitle={tr("Make Gachi your own.")} />
    <View style={{flexDirection:wide?'row':'column',alignItems:wide?'flex-start':'stretch',gap:18}}>
    <View style={{flex:wide?1.1:undefined,minWidth:0,gap:18}}><AccountCard />{session&&<Card><Button label={locale==='pt-BR'?'Meu passaporte de viagens':'My travel passport'} onPress={()=>router.push({pathname:'/traveler/[userId]',params:{userId:session.user.id}})}/></Card>}</View>
    <View style={{flex:wide?1:undefined,minWidth:0,gap:18}}>
    {session&&<AccountSecurity key={"security:"+session.user.id}/>}
    {session&&<BlockedUsers key={"blocks:"+session.user.id} userId={session.user.id}/>}
    <Card>
      <Text style={styles.cardTitle}>{t('Language')}</Text>
      <Text style={styles.subtitle}>{t('Choose your preferred language.')}</Text>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
        {(['en','pt-BR'] as const).map(l=><Pressable key={l} accessibilityRole="radio" accessibilityState={{checked:locale===l}} disabled={!localeReady} onPress={()=>selectLocale(l)} style={{padding:13,borderRadius:14,borderWidth:1,borderColor:locale===l?theme.accent:theme.border,backgroundColor:locale===l?theme.accentSoft:theme.background}}><Text style={styles.label}>{l==='en'?'English':'Português (Brasil)'}</Text></Pressable>)}
      </View>
    </Card>
    {session&&<PushSettings key={'push:'+session.user.id}/>}
    <Card><Button label={tr("Open offline itinerary")} onPress={()=>router.push('/offline')}/><Button label={tr("Privacy & terms")} onPress={()=>router.push('/privacy')}/></Card>
    <Card>
      <Text style={styles.cardTitle}>{tr("Appearance")}</Text>
      <Text style={styles.subtitle}>{tr("Choose a look for your entire app.")}</Text>
      <ResponsiveGrid minItemWidth={260} maxColumns={2} gap={12}>
      {Object.values(themes).map(base => {
        const option = getTheme(base.id, intensity);
        const selected = theme.id === option.id;
        return <Pressable
          key={option.id}
          accessibilityRole="radio"
          aria-checked={selected}
          accessibilityLabel={option.name}
          accessibilityState={{ checked: selected, disabled: !ready }}
          disabled={!ready}
          onPress={() => selectTheme(option.id)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, minHeight: 116, backgroundColor: selected ? theme.accentSoft : theme.background, borderWidth: 1.5, borderColor: selected ? theme.accent : theme.border, borderRadius: 18 }}
        >
          <View style={{ width: 64, height: 84, flexShrink: 0, borderRadius: 12, backgroundColor: option.background, padding: 8, borderWidth: 1, borderColor: option.border, overflow: 'hidden', gap: 6 }}>
            <Text style={{ color: option.accent, fontFamily: option.headingFont, fontSize: 15, fontWeight: '700' }}>gachi.</Text>
            <View style={{ flex: 1, backgroundColor: option.surface, borderRadius: 5, padding: 6, justifyContent: 'space-between' }}>
              <View style={{ height: 5, width: '85%', backgroundColor: option.ink, borderRadius: 2 }} />
              <View style={{ height: 16, borderRadius: 7, backgroundColor: option.accent }} />
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={styles.label}>{option.name}</Text>
            <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 18 }}>{option.description}</Text>
          </View>
          {selected && <Feather name="check-circle" size={21} color={theme.accent} />}
        </Pressable>;
      })}
      </ResponsiveGrid>
      <Text style={styles.label}>{tr("Color intensity")}</Text>
      <Text style={styles.subtitle}>{tr("Reduce the brightness of backgrounds, cards and buttons without changing your theme.")}</Text>
      <ResponsiveGrid minItemWidth={135} maxColumns={2} gap={10}>
        {(['original', 'soft'] as const).map(value => {
          const selected = intensity === value;
          const label = tr(value === 'original' ? 'Original colors' : 'Soft colors');
          const palette = getTheme(theme.id, value);
          return <Pressable key={value} accessibilityRole="radio" accessibilityLabel={label}
            aria-checked={selected} accessibilityState={{checked:selected, disabled:!ready}}
            disabled={!ready} onPress={() => selectIntensity(value)}
            style={{flexDirection:'row',alignItems:'center',gap:9,minHeight:48,padding:12,borderRadius:14,borderWidth:1.5,borderColor:selected?theme.accent:theme.border,backgroundColor:selected?theme.accentSoft:theme.background}}>
            <View style={{width:18,height:18,borderRadius:9,backgroundColor:palette.accent}}/>
            <Text style={[styles.label,{flex:1}]}>{label}</Text>
            {selected && <Feather name="check-circle" size={18} color={theme.accent}/>}
          </Pressable>;
        })}
      </ResponsiveGrid>
      {error ? <Text accessibilityRole="alert" style={{ color: theme.danger }}>{tr(error)}</Text> : null}
    </Card>
    </View>
    </View>
  </Screen>;
}
