import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { PriceChart } from '@/components/PriceChart';
import { Button, Card, Empty, Screen, StockBadge } from '@/components/ui';
import { Bar, companyProfile, money, priceHistory } from '@/lib/api';
// @ts-ignore Shared helper written in plain JS.
import { latestDay, stockRisk } from '@/lib/risk';
import { useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

const periods = ['1D', '1W', '1M', '3M', '1Y', '5Y'];

export default function Stock() {
  const p = useLocalSearchParams<{ symbol: string; name?: string; exchange?: string; currency?: string; logo?: string }>();
  const { session, admin } = useSession();
  const currency = p.currency || 'NGN';
  const [period, setPeriod] = useState('1M');
  const [bars, setBars] = useState<Bar[] | null>(null);
  const [chartState, setChartState] = useState<'loading' | 'ready' | 'closed' | 'error'>('loading');
  const [tab, setTab] = useState<'about' | 'book'>('about');
  const [about, setAbout] = useState<string | null>(null);
  const [name, setName] = useState(p.name || p.symbol);
  const [logo, setLogo] = useState(p.logo || null);

  useEffect(() => {
    let live = true;
    priceHistory(p.symbol, period, admin)
      .then(result => { if (live) { setBars(result); setChartState(result.length > 1 ? 'ready' : 'error'); } })
      .catch(error => { if (live) setChartState([401, 403, 503].includes(error?.status) ? 'closed' : 'error'); });
    return () => { live = false; };
  }, [p.symbol, period, admin, session]);

  useEffect(() => {
    companyProfile(p.symbol).then(company => {
      const text = String(company.description || '').trim();
      setAbout(text.length > 320 ? text.slice(0, text.lastIndexOf(' ', 320)) + '…' : text);
      if (company.name) setName(company.name);
      if (company.logoUrl) setLogo(company.logoUrl);
    }).catch(() => setAbout(''));
  }, [p.symbol]);

  const last = bars?.length ? bars[bars.length - 1] : null;
  const first = bars?.length ? bars[0] : null;
  const change = last && first && first.close > 0 ? (last.close - first.close) / first.close * 100 : null;
  const day = chartState === 'ready' ? latestDay(bars) : null;
  const risk = chartState === 'ready' ? stockRisk(bars) : null;
  const riskColor = { low: colors.green, medium: '#B7791F', high: colors.red }[risk?.level as string] || colors.muted;

  return (
    <Screen>
      <View style={s.top}>
        <Pressable accessibilityLabel="Back" onPress={() => router.back()} style={s.back}>
          <Ionicons name="chevron-back" size={24} color={colors.navy} />
        </Pressable>
      </View>

      <View style={s.head}>
        <StockBadge symbol={p.symbol} logoUrl={logo} size={60} />
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={s.name} numberOfLines={2}>{name}</Text>
          <Text style={s.ticker}>{p.symbol.split('.')[0]}{p.exchange ? ` · ${p.exchange}` : ''}</Text>
        </View>
      </View>

      {chartState === 'ready' && last ? (
        <View style={{ marginTop: 18 }}>
          <Text style={s.price}>{money(last.close, currency)}</Text>
          {change !== null ? (
            <Text style={[s.change, { color: change >= 0 ? colors.green : colors.red }]}>
              {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(2)}% <Text style={s.changeNote}>this period</Text>
            </Text>
          ) : null}
          <Text style={s.asOf}>MyStocks Africa · delayed · {last.time.slice(0, 16).replace('T', ' ')} UTC</Text>
        </View>
      ) : null}

      <Card style={{ marginTop: 16, paddingHorizontal: 12 }}>
        {chartState === 'loading' ? <ActivityIndicator color={colors.navy} style={{ height: 222 }} /> : null}
        {chartState === 'ready' && bars ? <PriceChart bars={bars} currency={currency} /> : null}
        {chartState === 'closed' ? <Empty icon="pulse" title="Prices are coming soon" line="We’re finishing approval with our market data partner." /> : null}
        {chartState === 'error' ? (
          <Empty icon="analytics-outline" title="No prices for this period" line="Try a longer period.">
            <Button label="Try 1 year" kind="ghost" onPress={() => { setChartState('loading'); setPeriod('1Y'); }} />
          </Empty>
        ) : null}
        {chartState !== 'closed' ? (
          <View style={s.periods}>
            {periods.map(item => (
              <Pressable key={item} onPress={() => { if (item !== period) { setChartState('loading'); setPeriod(item); } }} style={[s.period, period === item && s.periodOn]}>
                <Text style={[s.periodText, period === item && { color: '#fff' }]}>{item}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Card>

      {day ? (
        <View style={s.dayGrid}>
          {[['Open', day.open], ['High', day.high], ['Low', day.low], ['Close', day.close]].map(([label, value]) => (
            <View key={label as string} style={s.dayCell}>
              <Text style={s.dayLabel}>{label}</Text>
              <Text style={s.dayValue}>{money(value as number, currency)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {risk ? (
        <Card style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={s.dayLabel}>Risk level</Text>
            <Text style={[s.riskText, { color: riskColor }]}>{risk.label}</Text>
          </View>
          <View style={s.meter}>
            {['low', 'medium', 'high'].map((level, i) => (
              <View key={level} style={[s.meterPart, { backgroundColor: ['low', 'medium', 'high'].indexOf(risk.level ?? '') >= i ? riskColor : '#ECE6DA' }]} />
            ))}
          </View>
          <Text style={s.riskNote}>Based on how much the price has moved.</Text>
        </Card>
      ) : null}

      <Card style={{ marginTop: 12 }}>
        <View style={s.tabs}>
          {([['about', 'About'], ['book', 'Order book']] as const).map(([key, label]) => (
            <Pressable key={key} onPress={() => setTab(key)} style={[s.tab, tab === key && s.tabOn]}>
              <Text style={[s.tabText, tab === key && { color: colors.navy }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {tab === 'about' ? (
          about === null ? <ActivityIndicator color={colors.navy} style={{ marginVertical: 18 }} /> : (
            <Text style={s.about}>{about || 'No company profile yet.'}</Text>
          )
        ) : (
          <View style={{ alignItems: 'center', paddingVertical: 12 }}>
            <Ionicons name="list-outline" size={30} color={colors.navy} />
            <Text style={s.bookTitle}>No live order book yet</Text>
            <Text style={s.bookLine}>African exchanges don’t share live buy and sell orders through our data provider. Kete will show them here when they do.</Text>
          </View>
        )}
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', marginBottom: 8 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 22, fontWeight: '900', color: colors.navy },
  ticker: { fontSize: 14, color: colors.muted, marginTop: 2, fontWeight: '600' },
  price: { fontSize: 36, fontWeight: '900', color: colors.ink, letterSpacing: -0.5 },
  change: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  changeNote: { color: colors.muted, fontWeight: '600' },
  asOf: { fontSize: 12, color: colors.muted, marginTop: 6 },
  periods: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  period: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  periodOn: { backgroundColor: colors.navy },
  periodText: { fontSize: 13, fontWeight: '800', color: colors.muted },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 12 },
  dayCell: { width: '48.5%', backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 10 },
  dayLabel: { fontSize: 13, color: colors.muted, fontWeight: '700' },
  dayValue: { fontSize: 17, color: colors.ink, fontWeight: '800', marginTop: 4 },
  riskText: { fontSize: 16, fontWeight: '900' },
  meter: { flexDirection: 'row', gap: 6, marginTop: 12 },
  meterPart: { flex: 1, height: 8, borderRadius: 4 },
  riskNote: { fontSize: 12, color: colors.muted, marginTop: 8 },
  tabs: { flexDirection: 'row', backgroundColor: '#F1ECE2', borderRadius: 12, padding: 4, marginBottom: 12 },
  tab: { flex: 1, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: '#fff' },
  tabText: { fontSize: 14, fontWeight: '800', color: colors.muted },
  about: { fontSize: 15, color: colors.ink, lineHeight: 22 },
  bookTitle: { fontSize: 16, fontWeight: '800', color: colors.navy, marginTop: 8 },
  bookLine: { fontSize: 14, color: colors.muted, textAlign: 'center', marginTop: 4, lineHeight: 20 }
});
