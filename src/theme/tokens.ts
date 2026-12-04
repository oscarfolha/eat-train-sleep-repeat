export interface Palette {
  scheme: 'dark' | 'light';
  bg: string;
  bgElevated: string;
  card: string;
  cardHigh: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentInk: string;
  accentSoft: string;
  accentText: string;
  protein: string;
  carbs: string;
  fat: string;
  danger: string;
  warning: string;
  track: string;
  heroGradient: readonly [string, string, ...string[]];
  scrim: string;
  shadow: string;
  /** Selected segment in a Segmented control. */
  segmentActive: string;
  /** Switch thumb; undefined keeps the platform default. */
  switchThumb: string | undefined;
}

const dark: Palette = {
  scheme: 'dark',
  bg: '#0A0B0D',
  bgElevated: '#101215',
  card: '#14161A',
  cardHigh: '#1C1F24',
  border: 'rgba(255,255,255,0.07)',
  borderStrong: 'rgba(255,255,255,0.14)',
  text: '#F3F5EE',
  textMuted: '#9BA1A9',
  textFaint: '#60666F',
  accent: '#C6F432',
  accentInk: '#0A0B0D',
  accentSoft: 'rgba(198,244,50,0.13)',
  accentText: '#C6F432',
  protein: '#7CC4FF',
  carbs: '#FFB35C',
  fat: '#FF7A9A',
  danger: '#FF6363',
  warning: '#FFB35C',
  track: 'rgba(255,255,255,0.08)',
  heroGradient: ['#1B2309', '#11150B', '#0A0B0D'],
  scrim: 'rgba(0,0,0,0.6)',
  shadow: '#000000',
  segmentActive: '#2A2E35',
  switchThumb: '#FFFFFF',
};

const light: Palette = {
  scheme: 'light',
  bg: '#F3F4EF',
  bgElevated: '#FFFFFF',
  card: '#FFFFFF',
  cardHigh: '#EEF0E8',
  border: 'rgba(10,11,13,0.07)',
  borderStrong: 'rgba(10,11,13,0.14)',
  text: '#0E1013',
  textMuted: '#5A6069',
  textFaint: '#9AA0A8',
  accent: '#C6F432',
  accentInk: '#0A0B0D',
  accentSoft: 'rgba(120,160,0,0.13)',
  accentText: '#4A6B00',
  protein: '#2B86D6',
  carbs: '#D9821A',
  fat: '#DE4570',
  danger: '#D93B3B',
  warning: '#C77712',
  track: 'rgba(10,11,13,0.07)',
  heroGradient: ['#E4F5B5', '#EEF3DD', '#F3F4EF'],
  scrim: 'rgba(0,0,0,0.35)',
  shadow: '#000000',
  segmentActive: '#FFFFFF',
  switchThumb: undefined,
};

export const palettes = { dark, light } as const;

export const fonts = {
  display: 'SpaceGrotesk_700Bold',
  displayMedium: 'SpaceGrotesk_600SemiBold',
  body: 'Manrope_500Medium',
  bodyRegular: 'Manrope_400Regular',
  bodySemi: 'Manrope_600SemiBold',
  bodyBold: 'Manrope_700Bold',
  bodyHeavy: 'Manrope_800ExtraBold',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 } as const;
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
