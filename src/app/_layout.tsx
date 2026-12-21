import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text } from 'react-native';
import { colors } from '../components/ui';

const tabs = [
  { name: 'index', title: 'Home', symbol: '⌂' },
  { name: 'trips', title: 'Trips', symbol: '✈' },
  { name: 'friends', title: 'Friends', symbol: '♡' },
  { name: 'memories', title: 'Memories', symbol: '▧' },
  { name: 'profile', title: 'Profile', symbol: '◎' },
] as const;

export default function Layout() {
  return <>
    <StatusBar style="dark" />
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.green,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.border },
      tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
    }}>
      {tabs.map(tab => <Tabs.Screen key={tab.name} name={tab.name} options={{
        title: tab.title,
        tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 24 }}>{tab.symbol}</Text>,
      }} />)}
    </Tabs>
  </>;
}
