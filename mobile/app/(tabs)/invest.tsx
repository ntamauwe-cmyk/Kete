import { Href, router } from 'expo-router';
import { IconTile, Row, Screen, Section, Tag, Title } from '@/components/ui';
import { products, tools } from '@/lib/content';

export default function Invest() {
  return (
    <Screen>
      <Title sub="Pick what you want to own.">Invest</Title>
      {products.map(product => (
        <Row
          key={product.id}
          left={<IconTile icon={product.icon} letters={product.letters} tone={product.tone} size={48} />}
          title={product.name}
          line={product.line}
          muted={!product.route}
          right={<Tag label={{ soon: 'Soon', later: 'Later', free: 'Free' }[product.status]} kind={product.status} />}
          onPress={product.route ? () => router.push({ pathname: product.route, params: product.exchange ? { exchange: product.exchange } : {} } as Href) : undefined}
        />
      ))}
      <Section>Plan before you buy</Section>
      {tools.filter(tool => tool.route !== '/mykete').map(tool => (
        <Row
          key={tool.name}
          left={<IconTile icon={tool.icon} tone={tool.tone} size={44} />}
          title={tool.name}
          line={tool.line}
          right={tool.route ? undefined : <Tag label="Soon" kind="soon" />}
          onPress={tool.route ? () => router.push(tool.route as Href) : undefined}
        />
      ))}
    </Screen>
  );
}
