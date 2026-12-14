import { router } from 'expo-router';
import { IconTile, Row, Screen, Title } from '@/components/ui';
import { lessons } from '@/lib/content';

export default function Learn() {
  return (
    <Screen>
      <Title sub="Know what you own. Two minutes each.">Learn</Title>
      {lessons.map(lesson => (
        <Row
          key={lesson.id}
          left={<IconTile icon={lesson.icon} tone={lesson.tone} size={48} />}
          title={lesson.name}
          line={lesson.summary}
          onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: lesson.id } })}
        />
      ))}
    </Screen>
  );
}
