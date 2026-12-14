import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, Screen, Title } from '@/components/ui';
import { money } from '@/lib/api';
import { growthProjection } from '@/lib/content';
import { colors } from '@/lib/theme';

function Field({ label, value, onChange, suffix }: { label: string; value: string; onChange: (v: string) => void; suffix?: string }) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <View style={s.inputRow}>
        <TextInput value={value} onChangeText={v => onChange(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" style={s.input} />
        {suffix ? <Text style={s.suffix}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

export default function Plan() {
  const [start, setStart] = useState('50000');
  const [monthly, setMonthly] = useState('10000');
  const [years, setYears] = useState('5');
  const [rate, setRate] = useState('10');
  const result = growthProjection({ start: Number(start), monthly: Number(monthly), years: Number(years), rate: Number(rate) });
  const growth = Math.max(0, result.total - result.paidIn);
  const share = result.total > 0 ? result.paidIn / result.total : 1;

  return (
    <Screen>
      <Pressable accessibilityLabel="Back" onPress={() => router.back()} style={s.back}>
        <Ionicons name="chevron-back" size={24} color={colors.navy} />
      </Pressable>
      <View style={{ marginTop: 12 }}>
        <Title sub="See what steady saving can grow to.">Goal plan</Title>
      </View>

      <Card style={{ backgroundColor: colors.navy }}>
        <Text style={s.cardLabel}>In {Number(years) || 0} years you could have</Text>
        <Text style={s.cardBig}>{money(result.total, 'NGN')}</Text>
        <View style={s.bar}>
          <View style={[s.barPaid, { flex: share }]} />
          <View style={[s.barGrowth, { flex: 1 - share }]} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
          <Text style={s.legend}><Text style={{ color: '#fff' }}>●</Text> You put in {money(result.paidIn, 'NGN')}</Text>
          <Text style={s.legend}><Text style={{ color: colors.gold }}>●</Text> Growth {money(growth, 'NGN')}</Text>
        </View>
      </Card>

      <View style={{ marginTop: 16 }}>
        <Field label="Start with" value={start} onChange={setStart} suffix="₦" />
        <Field label="Add every month" value={monthly} onChange={setMonthly} suffix="₦" />
        <Field label="For how many years" value={years} onChange={setYears} suffix="years" />
        <Field label="Yearly growth you expect" value={rate} onChange={setRate} suffix="%" />
      </View>
      <Text style={s.note}>An example, not a promise. Real returns go up and down.</Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  cardLabel: { color: colors.gold, fontSize: 14, fontWeight: '700' },
  cardBig: { color: '#fff', fontSize: 32, fontWeight: '900', marginTop: 4 },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 16 },
  barPaid: { backgroundColor: '#fff' },
  barGrowth: { backgroundColor: colors.gold },
  legend: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
  field: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 10 },
  label: { fontSize: 13, color: colors.muted, fontWeight: '700' },
  inputRow: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, fontSize: 22, fontWeight: '800', color: colors.ink, paddingVertical: 4 },
  suffix: { fontSize: 16, color: colors.muted, fontWeight: '700' },
  note: { fontSize: 13, color: colors.muted, textAlign: 'center', marginTop: 8 }
});
