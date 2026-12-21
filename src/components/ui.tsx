import type { ReactNode, RefObject, ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme, type Theme } from './theme';

export function useAppStyles() {
  return makeStyles(useTheme().theme);
}

export function Screen({ children, scrollRef }: { children: ReactNode; scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null> }) {
  const styles = useAppStyles();
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={styles.page}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  const styles = useAppStyles();
  return <View style={styles.heading}><Text accessibilityRole="header" style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text></View>;
}

export function Card({ children }: { children: ReactNode }) {
  const styles = useAppStyles();
  return <View style={styles.card}>{children}</View>;
}

export function Button({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const styles = useAppStyles();
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, (disabled || pressed) && { opacity: 0.65 }]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  const styles = useAppStyles();
  return <Card><Text style={styles.cardTitle}>{title}</Text><Text style={styles.subtitle}>{description}</Text></Card>;
}

function makeStyles(theme: Theme) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    scroll: { paddingHorizontal: 22, paddingTop: 24, paddingBottom: 36, alignItems: 'center' },
    page: { width: '100%', maxWidth: 960, gap: 24 },
    heading: { gap: 9 },
    title: { color: theme.ink, fontSize: 38, fontWeight: '700', letterSpacing: -1.4, fontFamily: theme.headingFont },
    subtitle: { color: theme.muted, fontSize: 15, lineHeight: 23 },
    card: { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: theme.radius, padding: 20, gap: 14 },
    cardTitle: { color: theme.ink, fontSize: 22, fontWeight: '700', fontFamily: theme.headingFont },
    button: { backgroundColor: theme.accent, borderRadius: theme.id === 'editorial' ? 10 : 28, padding: 15, alignItems: 'center' },
    buttonText: { color: theme.onAccent, fontWeight: '700', fontSize: 16 },
    label: { color: theme.ink, fontWeight: '600', fontSize: 14 },
    input: { backgroundColor: theme.background, borderColor: theme.border, borderWidth: 1, borderRadius: 14, padding: 14, fontSize: 16, color: theme.ink },
  });
}
