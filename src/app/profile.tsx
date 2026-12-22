import Feather from '@expo/vector-icons/Feather';
import { Pressable, Text, View } from 'react-native';
import { themes, useTheme } from '../components/theme';
import { Card, Heading, ResponsiveGrid, Screen, useAppLayout, useAppStyles } from '../components/ui';
import AccountCard from '../components/account-card';
import { AccountSecurity } from '../components/account-security';
import { BlockedUsers } from '../components/blocked-users';
import { useAuth } from '../components/auth';

export default function Profile() {
  const { theme, selectTheme, ready, error } = useTheme();
  const styles = useAppStyles();
  const {session}=useAuth();
  const {wide} = useAppLayout();
  return <Screen>
    <Heading title="Profile" subtitle="Make Gachi your own." />
    <View style={{flexDirection:wide?'row':'column',alignItems:wide?'flex-start':'stretch',gap:18}}>
    <View style={{flex:wide?1.1:undefined,minWidth:0,gap:18}}><AccountCard /></View>
    <View style={{flex:wide?1:undefined,minWidth:0,gap:18}}>
    {session&&<AccountSecurity key={"security:"+session.user.id}/>}
    {session&&<BlockedUsers key={"blocks:"+session.user.id} userId={session.user.id}/>}
    <Card>
      <Text style={styles.cardTitle}>Appearance</Text>
      <Text style={styles.subtitle}>Choose a look for your entire app.</Text>
      <ResponsiveGrid minItemWidth={260} maxColumns={2} gap={12}>
      {Object.values(themes).map(option => {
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
      {error ? <Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text> : null}
    </Card>
    </View>
    </View>
  </Screen>;
}
