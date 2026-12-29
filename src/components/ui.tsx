import { Children, useMemo, useState, type ReactNode, type RefObject, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme, type Theme } from './theme';
import { useLocale } from './locale';

export const SIDEBAR_WIDTH = 220;
export const DESKTOP_BREAKPOINT = 1050;

export function useAppLayout() {
  const { width, height } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= DESKTOP_BREAKPOINT;
  const available = width - (desktop ? SIDEBAR_WIDTH : 0);
  const compact = available < 480;
  const gutter = available < 360 ? 12 : compact ? 16 : available < 800 ? 24 : 36;
  const contentWidth = Math.max(0, Math.min(1120, available - gutter * 2));
  return { desktop, compact, gutter, contentWidth, height, wide: contentWidth >= 720 };
}

export function useAppStyles() {
  const { theme } = useTheme();
  const { compact, gutter, wide } = useAppLayout();
  return useMemo(() => makeStyles(theme, compact, gutter, wide), [theme, compact, gutter, wide]);
}

export function Screen({ children, scrollRef, hideScrollbar = false }: { children: ReactNode; scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>; hideScrollbar?: boolean }) {
  const styles = useAppStyles();
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={!hideScrollbar} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={styles.page}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  const styles = useAppStyles();
  return <View style={styles.heading}><Text accessibilityRole="header" style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text></View>;
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const styles = useAppStyles();
  return <View style={[styles.card, style]}>{children}</View>;
}

// Measure the actual container, not the window: the sidebar, split panes and
// browser scrollbars can all reduce the width available to a grid.
export function ResponsiveGrid({ children, minItemWidth = 300, maxColumns = 3, gap = 16 }: { children: ReactNode; minItemWidth?: number; maxColumns?: number; gap?: number }) {
  const { contentWidth } = useAppLayout();
  const [measured, setMeasured] = useState(0);
  const width = measured || contentWidth;
  const columns = Math.max(1, Math.min(maxColumns, Math.floor((width + gap) / (minItemWidth + gap))));
  const cell = Math.max(0, (width - (columns - 1) * gap) / columns);
  return <View onLayout={e => setMeasured(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap, minWidth: 0 }}>
    {Children.toArray(children).map(child => <View key={typeof child === 'object' && child && 'key' in child ? String(child.key) : String(child)} style={{ width: columns === 1 ? '100%' : cell, minWidth: 0 }}>{child}</View>)}
  </View>;
}

export function Button({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const styles = useAppStyles();
  const {t}=useLocale();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, disabled && { opacity: 0.48 }, pressed && { opacity: 0.78 }]}><Text style={styles.buttonText}>{t(label)}</Text></Pressable>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  const styles = useAppStyles();
  return <Card style={{ borderStyle: 'dashed' }}><Text style={styles.cardTitle}>{title}</Text><Text style={styles.subtitle}>{description}</Text></Card>;
}

function makeStyles(theme: Theme, compact: boolean, gutter: number, wide: boolean) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    scroll: { paddingHorizontal: gutter, paddingTop: compact ? 22 : 32, paddingBottom: 44, alignItems: 'center' },
    page: { width: '100%', maxWidth: 1120, gap: compact ? 18 : 26, minWidth: 0 },
    heading: { gap: 7, minWidth: 0 },
    title: { color: theme.ink, fontSize: compact ? 32 : wide ? 48 : 40, fontWeight: '700', letterSpacing: compact ? -1 : -1.7, fontFamily: theme.headingFont },
    subtitle: { color: theme.muted, fontSize: 14, lineHeight: 22 },
    card: { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: theme.radius, padding: compact ? 15 : 22, gap: compact ? 12 : 16, minWidth: 0,
      ...Platform.select({ web: { boxShadow: theme.dark ? '0 5px 18px rgba(0,0,0,0.12)' : '0 4px 18px rgba(44,25,46,0.04)' }, default: {} }) },
    cardTitle: { color: theme.ink, fontSize: compact ? 20 : 24, fontWeight: '700', letterSpacing: -0.35, fontFamily: theme.headingFont },
    button: { backgroundColor: theme.accent, borderRadius: theme.id === 'editorial' ? 11 : 18, minHeight: 48, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
    buttonText: { color: theme.onAccent, fontWeight: '700', fontSize: 15, textAlign: 'center' },
    label: { color: theme.ink, fontWeight: '700', fontSize: 14 },
    input: { backgroundColor: theme.background, borderColor: theme.border, borderWidth: 1, borderRadius: theme.id === 'editorial' ? 10 : 13, padding: 12, minHeight: 46, fontSize: 16, color: theme.ink, minWidth: 0 },
  });
}
