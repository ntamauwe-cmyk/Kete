export const colors = {
  navy: '#0A2472',
  navyDeep: '#061A55',
  navySoft: '#1B3A99',
  gold: '#FFBA08',
  goldSoft: '#FFF3D1',
  cream: '#F6F2EA',
  card: '#FFFFFF',
  ink: '#121A33',
  muted: '#667085',
  line: '#E7E2D8',
  green: '#1F7A3A',
  greenSoft: '#E3F3E6',
  red: '#C2410C',
  redSoft: '#FDE7DC',
  teal: '#0F6E5A',
  blue: '#5B8EC9',
  amber: '#E9B44C',
  coral: '#E07A5F',
  purple: '#6D4BC2'
};

export const tones = {
  green: colors.green,
  teal: colors.teal,
  blue: colors.blue,
  amber: colors.amber,
  coral: colors.coral,
  purple: colors.purple,
  navy: colors.navy
} as const;

export type Tone = keyof typeof tones;

export const radius = { card: 22, tile: 16, pill: 999 };
