import { Text, View } from 'react-native';
import Svg, { G, Path, Rect, SvgXml } from 'react-native-svg';
import { colors } from '@/lib/theme';
import { keteK } from './keteK';

// The basket mark: a gold tile with a tilted 3x3 weave, as on the website.
export function BasketMark({ size = 46 }: { size?: number }) {
  const r = size / 46;
  const cells = [8, 21, 34].flatMap(y => [8, 21, 34].map(x => ({ x, y })));
  return (
    <View style={{
      width: size, height: size, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center',
      borderTopLeftRadius: 4 * r, borderTopRightRadius: 15 * r, borderBottomRightRadius: 4 * r, borderBottomLeftRadius: 15 * r
    }}>
      <Svg width={40 * r} height={40 * r} viewBox="0 0 52 52">
        <G rotation={-8} origin="26, 26">
          {cells.map(({ x, y }) => (
            <Rect key={`${x}-${y}`} x={x} y={y} width={10} height={10} rx={2.5} fill={colors.navy} stroke={colors.navy} strokeWidth={1.1} />
          ))}
        </G>
      </Svg>
    </View>
  );
}

// The full Kete logo: basket mark, woven K, "ETE" and the gold cord.
export function BrandLogo({ scale = 1, light = false }: { scale?: number; light?: boolean }) {
  const word = light ? '#fff' : colors.navy;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 * scale }}>
      <BasketMark size={46 * scale} />
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 31 * scale }}>
          <View style={{ marginLeft: -4 * scale, marginRight: -5 * scale }}>
            <SvgXml xml={keteK} width={34 * scale} height={34 * scale} />
          </View>
          <Text style={{ color: word, fontSize: 27 * scale, fontWeight: '900', letterSpacing: 2.3 * scale, lineHeight: 30 * scale }}>ETE</Text>
        </View>
        <Svg width={75 * scale} height={15 * scale} viewBox="0 0 90 16" style={{ marginTop: 2 * scale, marginLeft: scale }}>
          <Path d="M2 11C24 4 61 4 88 11" fill="none" stroke={colors.gold} strokeWidth={5.5} strokeLinecap="round" />
        </Svg>
      </View>
    </View>
  );
}
