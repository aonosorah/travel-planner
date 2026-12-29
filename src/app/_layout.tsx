import { useEffect } from 'react';
import { registerOfflineShell } from '../lib/offline-shell';
import Feather from '@expo/vector-icons/Feather';
import { router, Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, Pressable, Text, View } from 'react-native';
import { ThemeProvider, useTheme } from '../components/theme';
import { LocaleProvider,useLocale } from '../components/locale';
import { AuthProvider } from '../components/auth';
import {BrowserTabBadge} from '../components/browser-tab-badge';
import { FriendRequestBadgeProvider,useFriendRequestBadge } from '../components/friend-request-badge';
import { SIDEBAR_WIDTH, useAppLayout } from '../components/ui';

const tabs = [
  { name: 'index', title: 'Home', icon: 'home', href: '/' },
  { name: 'trips', title: 'Trips', icon: 'briefcase', href: '/trips' },
  { name: 'messages', title: 'Messages', icon: 'message-circle', href: '/messages' },
  { name: 'friends', title: 'Friends', icon: 'users', href: '/friends' },
  { name: 'memories', title: 'Memories', icon: 'image', href: '/memories' },
  { name: 'profile', title: 'Profile', icon: 'user', href: '/profile' },
] as const;

function DesktopNavigation({ active }: { active: string }) {
  const {t:tr}=useLocale();
  const { theme } = useTheme();
  const {t}=useLocale();
  const {count}=useFriendRequestBadge();
  const section = active.startsWith('chat/') ? 'messages' : active.startsWith('traveler/') ? 'friends' : active.includes('[tripId]') ? (active.startsWith('album/') ? 'memories' : 'trips') : active;
  return <View style={{width:SIDEBAR_WIDTH,backgroundColor:theme.surface,borderRightWidth:1,borderRightColor:theme.border,padding:18,gap:32}}>
    <Pressable accessibilityRole="button" accessibilityLabel={tr("Gachi home")} onPress={()=>router.navigate('/')} style={{paddingHorizontal:9,paddingTop:16}}>
      <Text style={{fontSize:36,fontWeight:'800',fontFamily:theme.headingFont,letterSpacing:-2,color:theme.accent}}>gachi.</Text>
      <Text style={{color:theme.muted,fontSize:12,lineHeight:19}}>{t('Travel together.')}</Text>
    </Pressable>
    <View accessibilityRole="tablist" style={{gap:6}}>
      {tabs.map(tab=>{
        const selected=tab.name===section;
        const pending=tab.name==='friends'?count:0;
        return <Pressable key={tab.name} accessibilityRole="tab" accessibilityLabel={t(tab.title)+(pending?', '+pending+' '+t(pending===1?'pending friend request':'pending friend requests'):'')} aria-selected={selected} accessibilityState={{selected}} onPress={()=>router.navigate(tab.href)}
          style={({pressed})=>({flexDirection:'row',alignItems:'center',gap:13,paddingHorizontal:13,minHeight:49,borderRadius:theme.id==='editorial'?10:15,backgroundColor:selected?theme.accentSoft:'transparent',opacity:pressed ? .65 : 1})}>
          <Feather name={tab.icon} color={selected?theme.accent:theme.muted} size={21}/>
          <Text style={{flex:1,color:selected?theme.accent:theme.ink,fontSize:15,fontWeight:selected?'700':'500'}}>{t(tab.title)}</Text>
          {pending>0&&<View style={{backgroundColor:theme.accent,minWidth:23,height:23,borderRadius:12,paddingHorizontal:5,alignItems:'center',justifyContent:'center'}}><Text style={{color:theme.onAccent,fontWeight:'700',fontSize:11}}>{pending>99?'99+':pending}</Text></View>}
          {selected&&<View style={{width:4,height:20,borderRadius:3,backgroundColor:theme.accent}}/>}
        </Pressable>;
      })}
    </View>
  </View>;
}

function Navigation() {
  const { theme } = useTheme();
  const {t}=useLocale();
  const { desktop, compact } = useAppLayout();
  const {count}=useFriendRequestBadge();
  return <>
    <StatusBar style={theme.dark ? 'light' : 'dark'} />
    <Tabs tabBar={desktop ? props=><DesktopNavigation active={props.state.routes[props.state.index].name}/> : undefined} screenOptions={{
      headerShown: false,
      sceneStyle: { backgroundColor: theme.background },
      tabBarPosition: desktop ? 'left' : 'bottom',
      tabBarActiveTintColor: theme.accent,
      tabBarInactiveTintColor: theme.muted,
      tabBarHideOnKeyboard: true,
      tabBarLabelPosition: 'below-icon',
      tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.border, paddingTop: 4, ...(Platform.OS==='web'&&!desktop?{height:68,paddingBottom:7}:{}) },
      tabBarLabelStyle: { fontSize: compact ? 10 : 12, fontWeight: '600' },
    }}>
      {tabs.map(tab => <Tabs.Screen key={tab.name} name={tab.name} options={{
        title: t(tab.title),
        tabBarAccessibilityLabel: t(tab.title)+(tab.name==='friends'&&count?', '+count+' '+t(count===1?'pending friend request':'pending friend requests'):''),
        tabBarBadge: tab.name==='friends'&&count>0?(count>99?'99+':count):undefined,
        tabBarBadgeStyle:{backgroundColor:theme.accent,color:theme.onAccent,fontSize:10,fontWeight:'700'},
        tabBarIcon: ({ focused }) => <View style={{ backgroundColor: focused ? theme.accentSoft : 'transparent', paddingHorizontal: compact ? 9 : 14, paddingVertical: 5, borderRadius: 14 }}>
          <Feather name={tab.icon} color={focused ? theme.accent : theme.muted} size={20} />
        </View>,
      }} />)}
      <Tabs.Screen name="itinerary/[tripId]" options={{ href: null }} />
      <Tabs.Screen name="budget/[tripId]" options={{ href: null }} />
      <Tabs.Screen name="stays/[tripId]" options={{ href: null }} />
      <Tabs.Screen name="album/[tripId]" options={{ href: null }} />
      <Tabs.Screen name="checklist/[tripId]" options={{ href: null }} />
      <Tabs.Screen name="reservations/[tripId]" options={{ href: null }} />
      <Tabs.Screen name="documents/[tripId]" options={{ href: null }} />
      <Tabs.Screen name="together/[tripId]" options={{ href: null }} />
      <Tabs.Screen name="group-chat/[tripId]" options={{ href: null }} />
      <Tabs.Screen name="chat/[userId]" options={{ href: null }} />
      <Tabs.Screen name="traveler/[userId]" options={{ href: null }} />
      <Tabs.Screen name="join/[token]" options={{href:null}}/>
      <Tabs.Screen name="travel-tools/[tripId]" options={{href:null}}/>
      <Tabs.Screen name="offline" options={{href:null}}/>
      <Tabs.Screen name="privacy" options={{href:null}}/>
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="trip-map/[tripId]" options={{ href: null }} />
    </Tabs>
  </>;
}

export default function Layout() {
  useEffect(()=>{registerOfflineShell();},[]);
  return <LocaleProvider><ThemeProvider><AuthProvider><BrowserTabBadge/><FriendRequestBadgeProvider><Navigation /></FriendRequestBadgeProvider></AuthProvider></ThemeProvider></LocaleProvider>;
}
