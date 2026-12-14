import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Button, Empty, Row, Screen, StockBadge, Tag, Title } from '@/components/ui';
import { Asset, marketAssets, money, Quote, quoteFor, quoteValues } from '@/lib/api';
import { useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

export default function Markets() {
  const { admin } = useSession();
  const params = useLocalSearchParams<{ exchange?: string }>();
  const [picked, setExchange] = useState<string | null>(null);
  const exchange = picked ?? (params.exchange || '');
  const [assets, setAssets] = useState<Asset[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'closed' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await marketAssets(admin);
      setAssets(result.assets);
      setQuotes(result.quotes);
      setState('ready');
    } catch (error: any) {
      setState([403, 503].includes(error?.status) ? 'closed' : 'error');
    }
  }, [admin]);

  useEffect(() => { Promise.resolve().then(load); }, [load]);

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };
  const listed = exchange ? assets.filter(asset => String(asset.exchange || '').toUpperCase().includes(exchange)) : assets;

  return (
    <Screen refresh={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.navy} />}>
      <View style={s.head}>
        <Title sub="African stocks · 15 min delay">Markets</Title>
        {state === 'ready' ? <Tag label="Live" kind="live" /> : null}
      </View>

      {state === 'ready' ? (
        <View style={s.chips}>
          {[['', 'All'], ['NGX', 'Nigeria'], ['NSE', 'Kenya'], ['JSE', 'South Africa'], ['GSE', 'Ghana']].map(([code, label]) => (
            <Pressable key={label} onPress={() => setExchange(code)} style={[s.chip, exchange === code && s.chipOn]}>
              <Text style={[s.chipText, exchange === code && s.chipTextOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {state === 'loading' ? <ActivityIndicator color={colors.navy} style={{ marginTop: 60 }} /> : null}

      {state === 'closed' ? (
        <Empty icon="pulse" title="Live prices are coming soon" line="We’re finishing approval with our market data partner. Try practice in the meantime.">
          <Button label="Try practice" icon="school" onPress={() => router.push('/practice')} />
          <Button label="Refresh" kind="ghost" onPress={() => { setState('loading'); load(); }} />
        </Empty>
      ) : null}

      {state === 'error' ? (
        <Empty icon="cloud-offline-outline" title="Couldn’t load prices" line="Check your connection and try again.">
          <Button label="Try again" onPress={() => { setState('loading'); load(); }} />
        </Empty>
      ) : null}

      {state === 'ready' && !listed.length ? (
        <Empty icon="search-outline" title="No stocks here yet" line="Try another market.">
          <Button label="Show all markets" kind="ghost" onPress={() => setExchange('')} />
        </Empty>
      ) : null}

      {state === 'ready' ? listed.map(asset => {
        const { price, percent } = quoteValues(quoteFor(quotes, asset));
        const up = (percent ?? 0) >= 0;
        return (
          <Row
            key={`${asset.symbol}-${asset.exchange}`}
            left={<StockBadge symbol={asset.symbol} logoUrl={asset.logoUrl} />}
            title={asset.name || asset.symbol}
            line={`${asset.symbol.split('.')[0]} · ${asset.exchange || ''}`}
            right={price !== null ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.price}>{money(price, asset.currency || 'NGN')}</Text>
                {percent !== null ? <Text style={[s.change, { color: up ? colors.green : colors.red }]}>{up ? '▲' : '▼'} {Math.abs(percent).toFixed(2)}%</Text> : null}
              </View>
            ) : undefined}
            onPress={() => router.push({ pathname: '/stock/[symbol]', params: { symbol: asset.symbol, name: asset.name || '', exchange: asset.exchange || '', currency: asset.currency || '', logo: asset.logoUrl || '' } })}
          />
        );
      }) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  chipTextOn: { color: '#fff' },
  price: { fontSize: 15, fontWeight: '800', color: colors.ink },
  change: { fontSize: 13, fontWeight: '700', marginTop: 2 }
});
