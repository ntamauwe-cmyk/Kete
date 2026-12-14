import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Href, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BrandLogo } from '@/components/BrandLogo';
import { Button, IconTile, Row, Screen, Section, Tag } from '@/components/ui';
import { products, tools } from '@/lib/content';
import { useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const { session, name } = useSession();
  return (
    <Screen>
      <View style={s.top}>
        <BrandLogo />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable accessibilityLabel="Support" onPress={() => router.push('/support')} style={s.help}>
            <Ionicons name="help" size={22} color={colors.navy} />
          </Pressable>
          <Pressable accessibilityLabel="Profile" onPress={() => router.push(session ? '/mykete' : '/signin')} style={s.profile}>
            <Ionicons name="person" size={20} color={colors.gold} />
          </Pressable>
        </View>
      </View>

      <LinearGradient colors={[colors.navyDeep, colors.navySoft]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
        <Svg width={200} height={60} viewBox="0 0 190 110" preserveAspectRatio="none" style={s.heroArt}>
          <Path d="M0 95 L35 82 L60 88 L95 55 L120 62 L150 30 L190 12" stroke={colors.gold} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.45} />
        </Svg>
        {session ? (
          <>
            <Text style={s.heroSmall}>{greeting()}</Text>
            <Text style={s.heroTitle}>{name ? `${name[0].toUpperCase()}${name.slice(1)}` : 'Welcome back'}</Text>
            <Text style={s.heroLine}>Your shares stay with your licensed broker.</Text>
            <View style={{ flexDirection: 'row', marginTop: 18 }}>
              <Button label="Open My Kete" icon="pie-chart" onPress={() => router.push('/mykete')} />
            </View>
          </>
        ) : (
          <>
            <Text style={s.heroTitle}>Invest in Africa’s markets.</Text>
            <Text style={s.heroLine}>Practise free, then own real shares through a licensed broker.</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <Button label="Get started" onPress={() => router.push({ pathname: '/signin', params: { mode: 'signup' } })} />
              <Button label="Sign in" kind="outline" onPress={() => router.push('/signin')} />
            </View>
          </>
        )}
      </LinearGradient>

      <Section>What you can invest in</Section>
      <View style={s.grid}>
        {products.map(product => (
          <Pressable
            key={product.id}
            disabled={!product.route}
            onPress={() => product.route && router.push({ pathname: product.route, params: product.exchange ? { exchange: product.exchange } : {} } as Href)}
            style={({ pressed }) => [s.tile, pressed && { transform: [{ scale: 0.97 }] }]}
          >
            <View style={s.tileTop}>
              <IconTile icon={product.icon} letters={product.letters} tone={product.tone} size={52} />
              <Tag label={{ soon: 'Soon', later: 'Later', free: 'Free' }[product.status]} kind={product.status} />
            </View>
            <Text style={s.tileName}>{product.name}</Text>
            <Text style={s.tileLine} numberOfLines={2}>{product.line}</Text>
          </Pressable>
        ))}
      </View>

      <Section>Only on Kete</Section>
      {tools.map(tool => (
        <Row
          key={tool.name}
          left={<IconTile icon={tool.icon} tone={tool.tone} size={44} />}
          title={tool.name}
          line={tool.line}
          right={tool.route ? undefined : <Tag label="Soon" kind="soon" />}
          onPress={tool.route ? () => router.push(tool.route as Href) : undefined}
        />
      ))}

      <Row left={<IconTile icon="chatbubbles-outline" tone="navy" size={44} />} title="Support" line="Answers and help from the Kete team" onPress={() => router.push('/support')} />

      <View style={s.safe}>
        <Ionicons name="shield-checkmark" size={26} color={colors.green} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.safeTitle}>Your money stays safe</Text>
          <Text style={s.safeLine}>Kete never holds your money. Your shares sit in your own name with a licensed broker.</Text>
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  help: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  profile: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: 26, padding: 22, paddingBottom: 58, overflow: 'hidden', minHeight: 220 },
  heroArt: { position: 'absolute', right: 0, bottom: 6 },
  heroSmall: { color: colors.gold, fontSize: 14, fontWeight: '700' },
  heroTitle: { color: '#fff', fontSize: 30, fontWeight: '900', letterSpacing: -0.5, marginTop: 2, maxWidth: 300 },
  heroLine: { color: 'rgba(255,255,255,0.82)', fontSize: 15, marginTop: 8, maxWidth: 290, lineHeight: 21 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  tile: { width: '48.5%', backgroundColor: '#fff', borderRadius: 22, padding: 14, marginBottom: 12, shadowColor: colors.navy, shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  tileName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  tileLine: { fontSize: 13, color: colors.muted, marginTop: 3, lineHeight: 18 },
  safe: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.greenSoft, borderRadius: 20, padding: 16, marginTop: 16 },
  safeTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  safeLine: { fontSize: 13, color: colors.muted, marginTop: 2, lineHeight: 18 }
});
