import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card, IconName, IconTile, Screen, Title } from '@/components/ui';
import { colors, Tone } from '@/lib/theme';

export const supportEmail = 'accounts@ketecapital.com';

// Short answers based on the reviewed articles in Kete's website help centre (help-centre.js).
const topics: { id: string; q: string; a: string; icon: IconName; tone: Tone; keys: string }[] = [
  { id: 'what', q: 'What does Kete do?', icon: 'information-circle-outline', tone: 'navy', keys: 'kete about money hold custody broker safe',
    a: 'Kete brings research, comparison and portfolio tools together. It never holds your money or shares and does not place orders. Your licensed broker checks your identity, holds your money and shares, and carries out your trades.' },
  { id: 'safe', q: 'Is my money safe?', icon: 'shield-checkmark-outline', tone: 'green', keys: 'safe money broker custody lost',
    a: 'Kete never touches your money. Your shares are held in your own name by your licensed broker. For anything about payments, withdrawals or orders, contact your broker.' },
  { id: 'prices', q: 'Why can’t I see prices yet?', icon: 'pulse-outline', tone: 'teal', keys: 'price prices quote live delayed market data mystocks',
    a: 'Prices come from MyStocks Africa and are delayed by about 15 minutes. We’re finishing approval to show them to everyone. Kete never guesses a price: when there isn’t one, it says so.' },
  { id: 'record', q: 'How do I add my shares?', icon: 'add-circle-outline', tone: 'blue', keys: 'add record trade buy sell portfolio holdings',
    a: 'Kete doesn’t place trades. After you buy through your broker, record the trade in My Kete on the Kete website with the units, price, fees and date. Your basket in the app updates from those records.' },
  { id: 'password', q: 'I forgot my password', icon: 'key-outline', tone: 'amber', keys: 'password forgot reset sign in login locked',
    a: 'On the Sign in screen, type your email and tap “Forgot password?”. We’ll email you a link to set a new one. Check your spam folder if it doesn’t arrive.' },
  { id: 'data', q: 'How is my data protected?', icon: 'lock-closed-outline', tone: 'purple', keys: 'data privacy protection secure encryption personal',
    a: 'Everything is sent over encrypted connections and stored encrypted. Only you can read your own records. On your phone, your sign-in is kept in the phone’s secure storage.' },
  { id: 'advice', q: 'Can Kete tell me what to buy?', icon: 'help-buoy-outline', tone: 'coral', keys: 'advice recommend buy which stock best',
    a: 'No. Kete explains how investing works and helps you plan, but it does not give investment, tax or legal advice. Speak to a licensed adviser for personal advice.' }
];

export default function Support() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const words = query.toLowerCase().split(/\s+/).filter(word => word.length > 2);
  const shown = words.length ? topics.filter(t => words.some(w => `${t.q} ${t.keys}`.toLowerCase().includes(w))) : topics;

  const email = () => Linking.openURL(`mailto:${supportEmail}?subject=${encodeURIComponent('Help with the Kete app')}`)
    .catch(() => Alert.alert('Email us', `Write to ${supportEmail} from any email app.`));

  return (
    <Screen>
      <Pressable accessibilityLabel="Back" onPress={() => router.back()} style={s.back}>
        <Ionicons name="chevron-back" size={24} color={colors.navy} />
      </Pressable>
      <View style={{ marginTop: 12 }}>
        <Title sub="Answers in seconds, or talk to us.">Support</Title>
      </View>

      <View style={s.search}>
        <Ionicons name="search" size={20} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search help" placeholderTextColor="#98A2B3" style={s.input} />
      </View>

      {shown.map(topic => (
        <Pressable key={topic.id} onPress={() => setOpen(open === topic.id ? null : topic.id)} style={s.item}>
          <View style={s.itemHead}>
            <IconTile icon={topic.icon} tone={topic.tone} size={40} />
            <Text style={s.q}>{topic.q}</Text>
            <Ionicons name={open === topic.id ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
          </View>
          {open === topic.id ? <Text style={s.a}>{topic.a}</Text> : null}
        </Pressable>
      ))}
      {!shown.length ? <Text style={s.none}>No answer for that yet. Email us below.</Text> : null}

      <Card style={{ marginTop: 18, backgroundColor: colors.navy }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name="chatbubbles" size={30} color={colors.gold} />
          <View style={{ flex: 1 }}>
            <Text style={s.contactTitle}>Still need help?</Text>
            <Text style={s.contactLine}>Email the Kete team. We reply on working days.</Text>
          </View>
        </View>
        <View style={{ marginTop: 14 }}>
          <Button label="Email support" icon="mail" onPress={email} />
        </View>
        <Text style={s.address}>{supportEmail}</Text>
      </Card>
      <Text style={s.note}>For payments, orders or identity checks, contact your broker.</Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, height: 52, marginBottom: 14, borderWidth: 1, borderColor: colors.line },
  input: { flex: 1, fontSize: 16, color: colors.ink, marginLeft: 10 },
  item: { backgroundColor: '#fff', borderRadius: 16, padding: 12, marginBottom: 10 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  q: { flex: 1, fontSize: 15.5, fontWeight: '800', color: colors.ink },
  a: { fontSize: 14.5, color: colors.muted, lineHeight: 21, marginTop: 10, marginLeft: 52 },
  none: { textAlign: 'center', color: colors.muted, marginVertical: 12 },
  contactTitle: { color: '#fff', fontSize: 18, fontWeight: '900' },
  contactLine: { color: 'rgba(255,255,255,0.8)', fontSize: 14, marginTop: 2 },
  address: { color: 'rgba(255,255,255,0.75)', fontSize: 13, textAlign: 'center', marginTop: 10 },
  note: { fontSize: 13, color: colors.muted, textAlign: 'center', marginTop: 12 }
});
