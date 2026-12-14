import Ionicons from '@expo/vector-icons/Ionicons';
import * as WebBrowser from 'expo-web-browser';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, IconTile, Screen } from '@/components/ui';
import { lessons } from '@/lib/content';
import { colors } from '@/lib/theme';

export default function Lesson() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lesson = lessons.find(item => item.id === id) || lessons[0];
  return (
    <Screen>
      <Pressable accessibilityLabel="Back" onPress={() => router.back()} style={s.back}>
        <Ionicons name="chevron-back" size={24} color={colors.navy} />
      </Pressable>
      <View style={{ alignItems: 'center', marginTop: 8 }}>
        <IconTile icon={lesson.icon} tone={lesson.tone} size={84} />
        <Text style={s.title}>{lesson.name}</Text>
        <Text style={s.summary}>{lesson.summary}</Text>
      </View>
      <Card style={{ marginTop: 22 }}>
        <Text style={s.label}>How it works</Text>
        <Text style={s.body}>{lesson.details}</Text>
      </Card>
      <Card style={{ marginTop: 12, backgroundColor: colors.goldSoft }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="checkmark-circle" size={20} color="#8A5A00" />
          <Text style={[s.label, { color: '#8A5A00', marginBottom: 0 }]}>Before you buy</Text>
        </View>
        <Text style={[s.body, { marginTop: 8 }]}>{lesson.check}</Text>
      </Card>
      <Pressable onPress={() => WebBrowser.openBrowserAsync(lesson.source)} style={s.source}>
        <Ionicons name="open-outline" size={16} color={colors.navy} />
        <Text style={s.sourceText}>Read the official guide</Text>
      </Pressable>
    </Screen>
  );
}

const s = StyleSheet.create({
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: '900', color: colors.navy, marginTop: 16 },
  summary: { fontSize: 16, color: colors.muted, textAlign: 'center', marginTop: 6, lineHeight: 22, paddingHorizontal: 10 },
  label: { fontSize: 14, fontWeight: '800', color: colors.navy, marginBottom: 6 },
  body: { fontSize: 15.5, color: colors.ink, lineHeight: 23 },
  source: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 20, padding: 10 },
  sourceText: { fontSize: 15, fontWeight: '700', color: colors.navy }
});
