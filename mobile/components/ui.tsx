import Ionicons from '@expo/vector-icons/Ionicons';
import { ReactNode, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SvgUri } from 'react-native-svg';
import { safeLogo } from '@/lib/api';
import { colors, radius, Tone, tones } from '@/lib/theme';

export type IconName = keyof typeof Ionicons.glyphMap;

export function Screen({ children, refresh }: { children: ReactNode; refresh?: ReactNode }) {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} refreshControl={refresh as any}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <View style={{ marginBottom: 18 }}>
      <Text style={styles.title}>{children}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

export function Section({ children }: { children: ReactNode }) {
  return <Text style={styles.section}>{children}</Text>;
}

export function IconTile({ icon, letters, tone = 'navy', size = 48 }: { icon?: IconName; letters?: string; tone?: Tone; size?: number }) {
  return (
    <View style={[styles.iconTile, { backgroundColor: tones[tone], width: size, height: size, borderRadius: size * 0.3 }]}>
      {icon ? <Ionicons name={icon} size={size * 0.5} color="#fff" /> : <Text style={[styles.letters, { fontSize: size * 0.34 }]}>{letters}</Text>}
    </View>
  );
}

const badgeTones: Tone[] = ['green', 'teal', 'blue', 'coral', 'purple', 'navy'];

export function StockBadge({ symbol, logoUrl, size = 46 }: { symbol: string; logoUrl?: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const logo = safeLogo(logoUrl);
  const ticker = symbol.split('.')[0];
  const tone = badgeTones[[...ticker].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % badgeTones.length];
  if (logo && !failed) {
    return (
      <View style={[styles.logoBox, { width: size, height: size, borderRadius: size * 0.3 }]}>
        <SvgUri uri={logo} width={size * 0.78} height={size * 0.78} onError={() => setFailed(true)} />
      </View>
    );
  }
  return <IconTile letters={ticker.slice(0, 3)} tone={tone} size={size} />;
}

export function Tag({ label, kind }: { label: string; kind: 'soon' | 'later' | 'free' | 'live' }) {
  const look = {
    soon: [colors.greenSoft, colors.green],
    later: ['#EEF0F3', colors.muted],
    free: [colors.goldSoft, '#8A5A00'],
    live: [colors.greenSoft, colors.green]
  }[kind];
  return (
    <View style={[styles.tag, { backgroundColor: look[0] }]}>
      {kind === 'live' ? <View style={styles.liveDot} /> : null}
      <Text style={[styles.tagText, { color: look[1] }]}>{label}</Text>
    </View>
  );
}

export function Row({ left, title, line, right, onPress, muted }: {
  left: ReactNode; title: string; line?: string; right?: ReactNode; onPress?: () => void; muted?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed, muted && { opacity: 0.72 }]}>
      {left}
      <View style={{ flex: 1, marginLeft: 14 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
        {line ? <Text style={styles.rowLine} numberOfLines={2}>{line}</Text> : null}
      </View>
      {right}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.muted} style={{ marginLeft: 6 }} /> : null}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({ label, onPress, kind = 'gold', busy, icon }: { label: string; onPress: () => void; kind?: 'gold' | 'navy' | 'ghost' | 'outline'; busy?: boolean; icon?: IconName }) {
  const look = {
    gold: { bg: colors.gold, fg: colors.navyDeep, border: colors.gold },
    navy: { bg: colors.navy, fg: '#fff', border: colors.navy },
    ghost: { bg: 'transparent', fg: colors.navy, border: 'transparent' },
    outline: { bg: 'transparent', fg: '#fff', border: 'rgba(255,255,255,0.55)' }
  }[kind];
  return (
    <Pressable onPress={onPress} disabled={busy} style={({ pressed }) => [styles.button, { backgroundColor: look.bg, borderColor: look.border }, pressed && { opacity: 0.85 }]}>
      {busy ? <ActivityIndicator color={look.fg} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon ? <Ionicons name={icon} size={18} color={look.fg} /> : null}
          <Text style={[styles.buttonText, { color: look.fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Empty({ icon, title, line, children }: { icon: IconName; title: string; line?: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={34} color={colors.navy} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {line ? <Text style={styles.emptyLine}>{line}</Text> : null}
      {children ? <View style={{ marginTop: 18, alignSelf: 'stretch', gap: 10 }}>{children}</View> : null}
    </View>
  );
}

export function Logo({ size = 40 }: { size?: number }) {
  return <Image source={require('@/assets/images/icon.png')} style={{ width: size, height: size, borderRadius: size * 0.26 }} />;
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.cream },
  scroll: { padding: 20, paddingBottom: 120 },
  title: { fontSize: 30, fontWeight: '800', color: colors.navy, letterSpacing: -0.5 },
  sub: { fontSize: 15, color: colors.muted, marginTop: 4 },
  section: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 26, marginBottom: 12 },
  iconTile: { alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  letters: { color: '#fff', fontWeight: '800', letterSpacing: 0.5 },
  logoBox: { backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  tag: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  tagText: { fontSize: 12, fontWeight: '700' },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.green, marginRight: 6 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, padding: 14, borderRadius: radius.tile, marginBottom: 10, shadowColor: '#0A2472', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  pressed: { transform: [{ scale: 0.985 }], opacity: 0.92 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  rowLine: { fontSize: 13.5, color: colors.muted, marginTop: 2 },
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 18, shadowColor: '#0A2472', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  button: { height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, borderWidth: 1.5 },
  buttonText: { fontSize: 16, fontWeight: '800' },
  empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 12 },
  emptyIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 20, fontWeight: '800', color: colors.navy, textAlign: 'center' },
  emptyLine: { fontSize: 15, color: colors.muted, textAlign: 'center', marginTop: 6, lineHeight: 21 }
});
