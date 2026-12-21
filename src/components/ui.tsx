import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const colors = {
  background: '#F7F7F2', white: '#FFFFFF', ink: '#22382F',
  muted: '#60736A', green: '#356B53', light: '#E1ECE1', border: '#DCE3DA',
};

export function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={styles.page}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return <View style={styles.heading}><Text style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text></View>;
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function Button({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, (disabled || pressed) && { opacity: 0.65 }]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <Card><Text style={styles.cardTitle}>{title}</Text><Text style={styles.subtitle}>{description}</Text></Card>;
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40, alignItems: 'center' },
  page: { width: '100%', maxWidth: 720, gap: 20 },
  heading: { gap: 8 },
  title: { color: colors.ink, fontSize: 35, fontWeight: '700', letterSpacing: -1.2 },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  card: { backgroundColor: colors.white, borderColor: colors.border, borderWidth: 1, borderRadius: 22, padding: 20, gap: 12 },
  cardTitle: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  button: { backgroundColor: colors.green, borderRadius: 14, padding: 15, alignItems: 'center' },
  buttonText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  label: { color: colors.ink, fontWeight: '600', fontSize: 14 },
  input: { backgroundColor: colors.white, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 13, fontSize: 16, color: colors.ink },
});
