import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { Button, Empty, Screen } from '@/components/ui';
import { colors } from '@/lib/theme';

export default function Practice() {
  return (
    <Screen>
      <Pressable accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="chevron-back" size={24} color={colors.navy} />
      </Pressable>
      <Empty icon="school" title="Practice is coming soon" line="Trade with practice money and learn how markets move, with nothing at risk.">
        <Button label="Learn the basics" icon="book" kind="navy" onPress={() => router.replace('/learn')} />
        <Button label="Plan a goal" kind="ghost" onPress={() => router.replace('/plan')} />
      </Empty>
    </Screen>
  );
}
