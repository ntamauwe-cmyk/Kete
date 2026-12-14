import { router } from 'expo-router';
import { Button, Empty, Screen } from '@/components/ui';

export default function NotFound() {
  return (
    <Screen>
      <Empty icon="compass-outline" title="This page isn’t here" line="Let’s get you back home.">
        <Button label="Go home" kind="navy" onPress={() => router.replace('/')} />
      </Empty>
    </Screen>
  );
}
