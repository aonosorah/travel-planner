import Feather from '@expo/vector-icons/Feather';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { ThemeProvider, useTheme } from '../components/theme';
import { AuthProvider } from '../components/auth';

const tabs = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'trips', title: 'Trips', icon: 'briefcase' },
  { name: 'friends', title: 'Friends', icon: 'users' },
  { name: 'memories', title: 'Memories', icon: 'image' },
  { name: 'profile', title: 'Profile', icon: 'user' },
] as const;

function Navigation() {
  const { theme } = useTheme();
  return <>
    <StatusBar style={theme.dark ? 'light' : 'dark'} />
    <Tabs screenOptions={{
      headerShown: false,
      sceneStyle: { backgroundColor: theme.background },
      tabBarActiveTintColor: theme.accent,
      tabBarInactiveTintColor: theme.muted,
      tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.border, paddingTop: 7 },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
    }}>
      {tabs.map(tab => <Tabs.Screen key={tab.name} name={tab.name} options={{
        title: tab.title,
        tabBarIcon: ({ focused }) => <View style={{ backgroundColor: focused ? theme.accentSoft : 'transparent', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14 }}>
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
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="trip-map/[tripId]" options={{ href: null }} />
    </Tabs>
  </>;
}

export default function Layout() {
  return <ThemeProvider><AuthProvider><Navigation /></AuthProvider></ThemeProvider>;
}
