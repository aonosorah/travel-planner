import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, colors, Heading, Screen, styles } from '../components/ui';

export default function Home() {
  return <Screen>
    <Text style={local.wordmark}>gachi.</Text>
    <View style={local.hero}>
      <Text style={local.heroTitle}>Good places. Better company.</Text>
      <Text style={local.heroText}>Make a plan, share the idea, and find your next adventure together.</Text>
      <Button label="Plan a trip" onPress={() => router.push('/trips')} />
    </View>
    <Heading title="Your next adventure" subtitle="Keep your travel ideas together, even before you decide where to go." />
    <Card>
      <Text style={styles.cardTitle}>Start with a destination</Text>
      <Text style={styles.subtitle}>Save the idea privately first. Friends and shared planning will come after account setup.</Text>
      <Button label="View my trips" onPress={() => router.push('/trips')} />
    </Card>
  </Screen>;
}

const local = StyleSheet.create({
  wordmark: { fontSize: 30, fontWeight: '800', color: colors.green, letterSpacing: -1.5 },
  hero: { backgroundColor: colors.light, borderRadius: 26, padding: 26, gap: 16 },
  heroTitle: { fontSize: 38, fontWeight: '700', letterSpacing: -1.5, color: colors.ink, maxWidth: 500 },
  heroText: { fontSize: 16, lineHeight: 24, color: colors.muted, maxWidth: 500 },
});
