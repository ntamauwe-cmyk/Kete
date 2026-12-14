import { useMemo, useState } from 'react';
import { GestureResponderEvent, LayoutChangeEvent, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { Bar, money } from '@/lib/api';
import { colors } from '@/lib/theme';

const HEIGHT = 200;

export function PriceChart({ bars, currency }: { bars: Bar[]; currency: string }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState<number | null>(null);

  const shape = useMemo(() => {
    if (!width || bars.length < 2) return null;
    const closes = bars.map(bar => bar.close);
    const min = Math.min(...closes);
    const max = Math.max(...closes);
    const span = max - min || 1;
    const x = (i: number) => (i / (bars.length - 1)) * width;
    const y = (v: number) => 12 + (1 - (v - min) / span) * (HEIGHT - 24);
    const line = bars.map((bar, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(bar.close).toFixed(1)}`).join(' ');
    return { line, area: `${line} L${width},${HEIGHT} L0,${HEIGHT} Z`, x, y };
  }, [bars, width]);

  const up = bars.length > 1 && bars[bars.length - 1].close >= bars[0].close;
  const stroke = up ? colors.green : colors.red;

  const pick = (event: GestureResponderEvent) => {
    if (!width || bars.length < 2) return;
    const ratio = Math.min(1, Math.max(0, event.nativeEvent.locationX / width));
    setIndex(Math.round(ratio * (bars.length - 1)));
  };

  const active = index !== null ? bars[index] : null;

  return (
    <View>
      <View style={{ height: 22, justifyContent: 'center' }}>
        {active ? (
          <Text style={{ color: colors.muted, fontSize: 13 }}>
            <Text style={{ color: colors.ink, fontWeight: '700' }}>{money(active.close, currency)}</Text>
            {'  ·  '}{active.time.slice(0, 16).replace('T', ' ')} UTC
          </Text>
        ) : null}
      </View>
      <View
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={pick}
        onResponderMove={pick}
        onResponderRelease={() => setIndex(null)}
        onResponderTerminate={() => setIndex(null)}
        style={{ height: HEIGHT }}
      >
        {shape ? (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={stroke} stopOpacity={0.22} />
                <Stop offset="1" stopColor={stroke} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={shape.area} fill="url(#fill)" />
            <Path d={shape.line} stroke={stroke} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {active && index !== null ? (
              <>
                <Line x1={shape.x(index)} x2={shape.x(index)} y1={0} y2={HEIGHT} stroke={colors.line} strokeWidth={1.5} />
                <Circle cx={shape.x(index)} cy={shape.y(active.close)} r={6} fill="#fff" stroke={stroke} strokeWidth={3} />
              </>
            ) : null}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}
