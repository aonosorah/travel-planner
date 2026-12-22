import { useLocale } from "../components/locale";
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { ImageBackground, Pressable, Text, View } from 'react-native';
import { useTheme } from '../components/theme';
import { NotificationBell } from '../components/notification-bell';
import { Screen, useAppLayout, useAppStyles } from '../components/ui';

const dayPhoto = require('../../assets/seoul-day.jpg');
const nightPhoto = require('../../assets/seoul-night.jpg');

const shortcuts = [
  { label: 'My trips', subtitle: 'Organize all your travel plans', icon: 'briefcase', route: '/trips' },
  { label: 'Friends', subtitle: 'Find your travel companions', icon: 'users', route: '/friends' },
  { label: 'Memories', subtitle: 'Revisit your shared albums', icon: 'image', route: '/memories' },
] as const;

export default function Home() {
  const {t:tr}=useLocale();
  const { theme } = useTheme();
  const styles = useAppStyles();
  const { compact, wide, desktop } = useAppLayout();
  const isEditorial = theme.id === 'editorial';
  return <Screen>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12}}>
      {desktop?<Text style={{color:theme.muted,fontWeight:'700',fontSize:14}}>{tr("Home")}</Text>:<Text style={{color:theme.accent,fontSize:34,fontWeight:'800',letterSpacing:-1.8,fontFamily:theme.headingFont}}>gachi.</Text>}
      <View style={{flexDirection:'row',gap:10,alignItems:'center'}}>
        <NotificationBell/>
        <Pressable accessibilityRole="button" accessibilityLabel={tr("Open profile and appearance")} onPress={()=>router.push('/profile')} style={({pressed})=>({width:44,height:44,borderRadius:22,backgroundColor:theme.accentSoft,alignItems:'center',justifyContent:'center',opacity:pressed ? .7 : 1})}>
          <Feather name="user" color={theme.accent} size={21}/>
        </Pressable>
      </View>
    </View>
    <View style={{gap:7}}>
      <Text accessibilityRole="header" style={{...styles.title,fontSize:compact?42:wide?62:50,letterSpacing:compact?-1.8:-2.6}}>
        {tr("Where to")} <Text style={{color:theme.accent,fontStyle:isEditorial?'italic':'normal'}}>{tr("next?")}</Text>
      </Text>
      <Text style={{...styles.subtitle,fontSize:16}}>{tr("Good places. Better company.")}</Text>
    </View>
    <View style={{flexDirection:wide?'row':'column',gap:18,alignItems:'stretch'}}>
      <View style={{flex:wide?1.75:undefined,minWidth:0,borderRadius:theme.radius,overflow:'hidden',backgroundColor:theme.surface}}>
        <ImageBackground source={theme.dark?nightPhoto:dayPhoto} resizeMode="cover" style={{minHeight:compact?330:wide?380:360,justifyContent:'flex-end'}} accessibilityLabel="Illustrative Seoul travel inspiration">
          <View style={{padding:compact?18:26,backgroundColor:theme.dark?'#10172599':'#241B24C9',gap:10}}>
            <View style={{flexDirection:'row',alignItems:'center',gap:6}}><Feather name="map-pin" color="#FFFFFF" size={15}/><Text style={{color:'#FFFFFF',fontSize:13,fontWeight:'600'}}>Seoul, South Korea · Inspiration</Text></View>
            <Text style={{color:'#FFFFFF',fontSize:compact?28:36,fontWeight:'700',letterSpacing:-0.9,fontFamily:theme.headingFont}}>{tr("Your next adventure")}</Text>
            <Pressable accessibilityRole="button" onPress={()=>router.push('/trips')} style={({pressed})=>({flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:14,alignSelf:'flex-start',backgroundColor:theme.accent,borderRadius:theme.id==='editorial'?10:16,minHeight:48,paddingHorizontal:17,paddingVertical:12,opacity:pressed ? .8 : 1})}>
              <Text style={{color:theme.onAccent,fontWeight:'700',fontSize:15}}>{tr("Plan a trip")}</Text><Feather name="arrow-right" size={18} color={theme.onAccent}/>
            </Pressable>
          </View>
        </ImageBackground>
      </View>
      <View style={{flex:wide?1:undefined,minWidth:0,gap:13,justifyContent:'center'}}>
        <Text style={styles.cardTitle}>{tr("Your travel space")}</Text>
        {shortcuts.map(item=><Pressable key={item.label} accessibilityRole="button" onPress={()=>router.push(item.route)} style={({pressed})=>({flexDirection:'row',alignItems:'center',gap:12,padding:compact?14:17,borderRadius:theme.radius,backgroundColor:theme.surface,borderColor:theme.border,borderWidth:1,minHeight:84,opacity:pressed ? .7 : 1})}>
          <View style={{backgroundColor:theme.accentSoft,borderRadius:theme.id==='editorial'?10:15,width:47,height:47,alignItems:'center',justifyContent:'center'}}><Feather name={item.icon} size={22} color={theme.accent}/></View>
          <View style={{flex:1,minWidth:0,gap:4}}>
            <Text style={{color:theme.ink,fontSize:16,fontWeight:'700'}}>{item.label}</Text>
            <Text style={{color:theme.muted,fontSize:13,lineHeight:19}}>{item.subtitle}</Text>
          </View>
          <Feather name="arrow-up-right" size={19} color={theme.accent}/>
        </Pressable>)}
      </View>
    </View>
  </Screen>;
}
