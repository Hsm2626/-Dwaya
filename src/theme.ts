// Dwaya design tokens. Big type, strong contrast, calm colours.

export const colors = {
  primary: '#0F766E',
  primaryDark: '#115E59',
  primarySoft: '#E3F2EF',
  primaryTint: '#CCE9E3',
  accent: '#F4A261',
  accentSoft: '#FDF0E4',
  bg: '#F7F5F0',
  card: '#FFFFFF',
  border: '#E7E3DA',
  text: '#1C2626',
  muted: '#64706F',
  faint: '#9AA5A3',
  pharmacy: '#15803D',
  pharmacyDark: '#116632',
  pharmacySoft: '#E5F5EA',
  danger: '#DC2626',
  dangerDark: '#B91C1C',
  dangerSoft: '#FDECEC',
  warning: '#D97706',
  warningSoft: '#FEF3DC',
  success: '#16A34A',
  successSoft: '#E7F7EC',
  white: '#FFFFFF',
  overlay: 'rgba(10, 30, 28, 0.55)',
};

export const pillColors: { id: string; hex: string }[] = [
  { id: 'white', hex: '#F8FAFC' },
  { id: 'yellow', hex: '#FACC15' },
  { id: 'orange', hex: '#FB923C' },
  { id: 'pink', hex: '#F472B6' },
  { id: 'red', hex: '#EF4444' },
  { id: 'blue', hex: '#60A5FA' },
  { id: 'green', hex: '#4ADE80' },
  { id: 'purple', hex: '#A78BFA' },
  { id: 'brown', hex: '#B45309' },
];

export const fonts = {
  regular: 'Cairo_400Regular',
  semibold: 'Cairo_600SemiBold',
  bold: 'Cairo_700Bold',
  extrabold: 'Cairo_800ExtraBold',
};

export type FontWeight = keyof typeof fonts;

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
};

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  xxl: 30,
};

export const shadow = {
  card: {
    shadowColor: '#0B2B27',
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  raised: {
    shadowColor: '#0B2B27',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
};
