import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Empty, IconTile, Row, Screen, Section, StockBadge, Title } from '@/components/ui';
import { db, money } from '@/lib/api';
import { useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

type Trade = { symbol: string; instrument_name?: string; exchange?: string; side: 'buy' | 'sell'; units: number; unit_price: number; trade_fees?: number; currency: string };
type Holding = { symbol: string; name: string; exchange: string; currency: string; units: number; cost: number };
type Watch = { instrument_id: string; instrument_name?: string; instrument_symbol?: string; instrument_exchange?: string };

function holdingsFrom(trades: Trade[]): Holding[] {
  const map = new Map<string, Holding>();
  // Oldest first so average cost follows the order trades happened.
  for (const trade of [...trades].reverse()) {
    const key = `${trade.symbol}|${trade.currency}`;
    const current = map.get(key) || { symbol: trade.symbol, name: trade.instrument_name || trade.symbol, exchange: trade.exchange || '', currency: trade.currency, units: 0, cost: 0 };
    const units = Number(trade.units) || 0;
    if (trade.side === 'buy') {
      current.units += units;
      current.cost += units * (Number(trade.unit_price) || 0) + (Number(trade.trade_fees) || 0);
    } else if (current.units > 0) {
      const share = Math.min(units, current.units) / current.units;
      current.cost -= current.cost * share;
      current.units -= Math.min(units, current.units);
    }
    map.set(key, current);
  }
  return [...map.values()].filter(h => h.units > 1e-9);
}

export default function MyKete() {
  const { session, name, signOut } = useSession();
  const [holdings, setHoldings] = useState<Holding[] | null>(null);
  const [watch, setWatch] = useState<Watch[]>([]);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [trades, watchlist] = await Promise.all([
        db<Trade[]>('portfolio_transactions?select=symbol,instrument_name,exchange,side,units,unit_price,trade_fees,currency&order=executed_at.desc,created_at.desc,id.desc'),
        db<Watch[]>('watchlist_items?select=instrument_id,instrument_name,instrument_symbol,instrument_exchange&order=created_at.desc').catch(() => [])
      ]);
      setHoldings(holdingsFrom(trades));
      setWatch(watchlist);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [session]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!session) {
    return (
      <Screen>
        <Title>My Kete</Title>
        <Empty icon="pie-chart" title="Your basket lives here" line="Sign in to see your shares, plans and watchlist.">
          <Button label="Sign in" kind="navy" onPress={() => router.push('/signin')} />
          <Button label="Create free account" kind="ghost" onPress={() => router.push({ pathname: '/signin', params: { mode: 'signup' } })} />
        </Empty>
        <Row left={<IconTile icon="chatbubbles-outline" tone="navy" size={44} />} title="Support" line="Answers and help from the Kete team" onPress={() => router.push('/support')} />
      </Screen>
    );
  }

  const byCurrency = new Map<string, number>();
  for (const h of holdings || []) byCurrency.set(h.currency, (byCurrency.get(h.currency) || 0) + h.cost);
  const totalCost = (holdings || []).reduce((sum, h) => sum + h.cost, 0);
  const biggest = (holdings || []).reduce<Holding | null>((top, h) => (!top || h.cost > top.cost ? h : top), null);
  const biggestShare = biggest && totalCost > 0 && byCurrency.size === 1 ? biggest.cost / totalCost : null;
  const health = !holdings?.length ? null : holdings.length >= 5 && (biggestShare ?? 0) < 0.35 ? ['Well spread', colors.green] : holdings.length >= 3 ? ['Getting there', '#B7791F'] : ['Add more variety', colors.red];

  return (
    <Screen refresh={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.navy} />}>
      <View style={s.head}>
        <Title sub={name ? `Hi ${name}` : undefined}>My Kete</Title>
        <Pressable accessibilityLabel="Sign out" onPress={() => Alert.alert('Sign out?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: signOut }])} style={s.iconButton}>
          <Ionicons name="log-out-outline" size={22} color={colors.navy} />
        </Pressable>
      </View>

      {holdings === null && !failed ? <ActivityIndicator color={colors.navy} style={{ marginTop: 40 }} /> : null}
      {failed ? (
        <Empty icon="cloud-offline-outline" title="Couldn’t load your basket" line="Check your connection and try again.">
          <Button label="Try again" onPress={load} />
        </Empty>
      ) : null}

      {holdings && !failed ? (
        <>
          <Card style={{ backgroundColor: colors.navy }}>
            <Text style={s.cardLabel}>Paid in</Text>
            {byCurrency.size ? [...byCurrency].map(([currency, total]) => (
              <Text key={currency} style={s.cardBig}>{money(total, currency)}</Text>
            )) : <Text style={s.cardBig}>Nothing yet</Text>}
            <Text style={s.cardSmall}>{holdings.length} {holdings.length === 1 ? 'holding' : 'holdings'} · from your recorded trades</Text>
          </Card>

          {health ? (
            <Card style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="heart" size={28} color={health[1]} />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={s.healthLabel}>Basket health</Text>
                <Text style={[s.healthValue, { color: health[1] }]}>{health[0]}</Text>
                {biggestShare !== null && biggest ? <Text style={s.healthLine}>Biggest: {biggest.symbol.split('.')[0]} at {Math.round(biggestShare * 100)}% of what you paid</Text> : null}
              </View>
            </Card>
          ) : null}

          <Section>Your shares</Section>
          {holdings.length ? holdings.map(h => (
            <Row
              key={`${h.symbol}|${h.currency}`}
              left={<StockBadge symbol={h.symbol} />}
              title={h.name}
              line={`${h.units.toLocaleString('en-NG', { maximumFractionDigits: 4 })} shares · avg ${money(h.cost / h.units, h.currency)}`}
              onPress={() => router.push({ pathname: '/stock/[symbol]', params: { symbol: h.symbol, name: h.name, exchange: h.exchange, currency: h.currency } })}
            />
          )) : (
            <Empty icon="basket-outline" title="No shares yet" line="When you buy through your broker, record it here to track your basket.">
              <Button label="Try practice first" icon="school" onPress={() => router.push('/practice')} />
            </Empty>
          )}

          <Section>Account</Section>
          <Row left={<IconTile icon="chatbubbles-outline" tone="navy" size={44} />} title="Support" line="Answers and help from the Kete team" onPress={() => router.push('/support')} />

          {watch.length ? (
            <>
              <Section>Watching</Section>
              {watch.map(w => (
                <Row key={w.instrument_id} left={<StockBadge symbol={w.instrument_symbol || '?'} size={40} />} title={w.instrument_name || w.instrument_symbol || 'Stock'} line={w.instrument_exchange} />
              ))}
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  iconButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  cardLabel: { color: colors.gold, fontSize: 14, fontWeight: '700' },
  cardBig: { color: '#fff', fontSize: 30, fontWeight: '900', marginTop: 4 },
  cardSmall: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 8 },
  healthLabel: { fontSize: 13, color: colors.muted, fontWeight: '700' },
  healthValue: { fontSize: 18, fontWeight: '900', marginTop: 1 },
  healthLine: { fontSize: 13, color: colors.muted, marginTop: 2 }
});
