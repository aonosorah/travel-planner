import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { ImageBackground, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../components/theme';
import { NotificationBell } from '../components/notification-bell';
import { Screen, useAppStyles } from '../components/ui';

const dayPhoto = require('../../assets/seoul-day.jpg');
const nightPhoto = require('../../assets/seoul-night.jpg');

export default function Home() {
  const { theme } = useTheme();
  const styles = useAppStyles();
  const { width } = useWindowDimensions();
  const wide = width >= 790;
  const isEditorial = theme.id === 'editorial';
  return <Screen>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: isEditorial ? theme.ink : theme.accent, fontSize: 34, fontWeight: '800', letterSpacing: -1.8, fontFamily: theme.headingFont }}>gachi.</Text>
      <View style={{flexDirection:'row',gap:10,alignItems:'center'}}><NotificationBell/>
      <Pressable accessibilityRole="button" accessibilityLabel="Open profile and appearance" onPress={() => router.push('/profile')} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name="user" color={theme.accent} size={21} />
      </Pressable></View>
    </View>
    <View style={{ gap: 7 }}>
      <Text accessibilityRole="header" style={{ ...styles.title, fontSize: wide ? 54 : 43, lineHeight: wide ? 61 : 49 }}>
        Where to <Text style={{ color: isEditorial ? theme.accent : theme.ink, fontStyle: isEditorial ? 'italic' : 'normal' }}>next?</Text>
      </Text>
      <View style={{ width: 112, height: 4, borderRadius: 4, backgroundColor: theme.accent, opacity: 0.8 }} />
      <Text style={styles.subtitle}>Good places. Better company.</Text>
    </View>
    <View style={{ flexDirection: wide ? 'row' : 'column', gap: 18, alignItems: 'stretch' }}>
      <View style={{ flex: wide ? 1.65 : undefined, borderRadius: theme.radius, overflow: 'hidden', minHeight: wide ? 390 : 345, backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }}>
        <ImageBackground source={theme.dark ? nightPhoto : dayPhoto} resizeMode="cover" style={{ flex: 1, minHeight: wide ? 390 : 345, justifyContent: 'flex-end' }} accessibilityLabel="Illustrative Seoul travel inspiration">
          <View style={{ backgroundColor: theme.dark ? '#101624E6' : '#251A20C9', padding: 20, gap: 9 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>Travel inspiration · Seoul</Text>
            <Text style={{ color: '#FFFFFF', fontSize: 30, fontWeight: '700', letterSpacing: -0.8, fontFamily: theme.headingFont }}>Your next adventure</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/trips')} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, alignSelf: 'flex-start', backgroundColor: theme.accent, borderRadius: 24, paddingVertical: 11, paddingHorizontal: 16 }}>
              <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 15 }}>Plan a trip</Text><Feather name="arrow-right" size={18} color={theme.onAccent} />
            </Pressable>
          </View>
        </ImageBackground>
      </View>
      <View style={{ flex: wide ? 1 : undefined, gap: 12, justifyContent: 'center' }}>
        <Text style={styles.cardTitle}>Make it yours</Text>
        {([
          { label: 'My trips', subtitle: 'Create and revisit your plans', icon: 'briefcase', route: '/trips' },
          { label: 'Friends', subtitle: 'Find your travel people', icon: 'users', route: '/friends' },
          { label: 'Memories', subtitle: 'Keep the moments together', icon: 'image', route: '/memories' },
        ] as const).map(item => <Pressable key={item.label} accessibilityRole="button" onPress={() => router.push(item.route)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15, borderRadius: theme.radius, backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, opacity: pressed ? 0.7 : 1 })}>
          <View style={{ backgroundColor: theme.accentSoft, borderRadius: 14, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Feather name={item.icon} size={21} color={theme.accent} /></View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: theme.ink, fontSize: 16, fontWeight: '700' }}>{item.label}</Text>
            <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 18 }}>{item.subtitle}</Text>
          </View>
          <Feather name="chevron-right" size={18} color={theme.muted} />
        </Pressable>)}
      </View>
    </View>
  </Screen>;
}
