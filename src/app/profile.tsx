import Feather from '@expo/vector-icons/Feather';
import { Pressable, Text, View } from 'react-native';
import { themes, useTheme } from '../components/theme';
import { Card, Heading, Screen, useAppStyles } from '../components/ui';

export default function Profile() {
  const { theme, selectTheme, ready, error } = useTheme();
  const styles = useAppStyles();
  return <Screen>
    <Heading title="Profile" subtitle="Make Gachi your own." />
    <Card>
      <Text style={styles.cardTitle}>Appearance</Text>
      <Text style={styles.subtitle}>Choose a look for your entire app.</Text>
      {Object.values(themes).map(option => {
        const selected = theme.id === option.id;
        return <Pressable
          key={option.id}
          accessibilityRole="radio"
          accessibilityState={{ checked: selected, disabled: !ready }}
          disabled={!ready}
          onPress={() => selectTheme(option.id)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, backgroundColor: selected ? theme.accentSoft : theme.background, borderWidth: 1.5, borderColor: selected ? theme.accent : theme.border, borderRadius: 18 }}
        >
          <View style={{ width: 66, height: 76, borderRadius: 12, backgroundColor: option.background, padding: 8, borderWidth: 1, borderColor: option.border, overflow: 'hidden', gap: 6 }}>
            <Text style={{ color: option.accent, fontFamily: option.headingFont, fontSize: 15, fontWeight: '700' }}>gachi.</Text>
            <View style={{ flex: 1, backgroundColor: option.surface, borderRadius: 5, padding: 6, justifyContent: 'space-between' }}>
              <View style={{ height: 5, width: '85%', backgroundColor: option.ink, borderRadius: 2 }} />
              <View style={{ height: 16, borderRadius: 7, backgroundColor: option.accent }} />
            </View>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.label}>{option.name}</Text>
            <Text style={{ color: theme.muted, fontSize: 13, lineHeight: 18 }}>{option.description}</Text>
          </View>
          {selected && <Feather name="check-circle" size={21} color={theme.accent} />}
        </Pressable>;
      })}
      {error ? <Text accessibilityRole="alert" style={{ color: theme.danger }}>{error}</Text> : null}
    </Card>
    <Card><Text style={styles.cardTitle}>Your account</Text><Text style={styles.subtitle}>Local preview. Your trip drafts and appearance stay on this device.</Text></Card>
  </Screen>;
}
