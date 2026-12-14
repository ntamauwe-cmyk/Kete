import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/lib/theme';

type IconName = keyof typeof Ionicons.glyphMap;

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return (
    <View style={{ width: 54, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.gold : 'transparent' }}>
      <Ionicons name={(focused ? name : `${name}-outline`) as IconName} size={22} color={focused ? colors.navyDeep : colors.muted} />
    </View>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const tabs: [string, string, IconName][] = [
    ['index', 'Home', 'home'],
    ['invest', 'Invest', 'trending-up'],
    ['mykete', 'My Kete', 'pie-chart'],
    ['markets', 'Markets', 'pulse'],
    ['learn', 'Learn', 'book']
  ];
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '700', marginTop: 4 },
        tabBarStyle: {
          position: 'absolute', left: 12, right: 12, bottom: Math.max(insets.bottom, 10),
          marginHorizontal: 12, height: 72, paddingTop: 10, paddingBottom: 10,
          borderRadius: 26, backgroundColor: '#fff', borderTopWidth: 0,
          shadowColor: colors.navy, shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 },
          elevation: 12, ...(Platform.OS === 'android' ? {} : {})
        }
      }}
    >
      {tabs.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ focused }) => <TabIcon name={icon} focused={focused} /> }} />
      ))}
    </Tabs>
  );
}
