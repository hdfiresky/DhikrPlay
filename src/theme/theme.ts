import type { ViewStyle } from 'react-native';

/**
 * DhikrPlay design tokens.
 *
 * One warm-paper monochrome system: paper page, near-white cards, charcoal ink
 * and two muted greys. Black is spent only on the single primary action of a
 * screen. Surfaces separate with a hairline plus a low, soft shadow instead of
 * outlines.
 *
 * Contrast (WCAG): ink on bg ≈ 16.5:1, inkMuted on bg ≈ 6.0:1 (body safe),
 * inkSubtle ≈ 3.9:1 (large text / placeholder / icons only).
 */
export const colors = {
  /** Page: warm paper. */
  bg: '#F4F2EC',
  /** Optional top-of-page wash, barely lighter than the page. */
  bgWash: '#FAF8F3',
  /** Cards, bars, inputs. */
  surface: '#FDFCF9',
  /** Tonal fills inside a card (secondary actions, stepper keys). */
  surfaceAlt: '#F0EDE5',
  /** Inactive / switched-off fills. */
  surfaceSunken: '#EAE6DC',
  /** Charcoal ink. */
  ink: '#17150F',
  inkPressed: '#000000',
  /** Supporting copy that must still read as body text. */
  inkMuted: '#5F5B52',
  /** Placeholders, chevrons, decorative icons (large / non-essential only). */
  inkSubtle: '#7C776D',
  /** Type and icons on an ink surface. */
  onInk: '#FBFAF6',
  /** 1 dp separators on paper and on cards. */
  hairline: '#E6E2D8',
  hairlineStrong: '#D9D4C7',
  /** Progress track. */
  track: '#E9E5DA',
  disabledFill: '#E9E5DC',
  disabledInk: '#6E695F',
  /** Warm shadow ink, never pure black. */
  shadow: '#221C14',
} as const;

/** 4 / 8 point grid. */
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 12,
  md: 16,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

/** Shared geometry. Every screen reads its padding/height from here. */
export const layout = {
  /** Single page padding used by headers, cards and footers. */
  pagePadding: 24,
  /** Inner padding of inputs and stepper groups. */
  controlPadding: 20,
  /** Header row height, identical on all three screens. */
  headerHeight: 64,
  /** Space between the safe-area top and the header row. */
  screenTop: 16,
  /** Filled primary action. */
  controlHeight: 64,
  /** Secondary / tonal actions. */
  controlHeightCompact: 56,
  /** Floating tab bar: 56 dp item + 2×8 padding + 2×1 hairline. */
  tabBarHeight: 74,
  tabBarGap: 12,
  tabBarInset: 24,
  /** WCAG/Android minimum touch target. */
  minTouch: 56,
} as const;

/**
 * Type scale. Body copy never drops below 16 sp, and the count numeral never
 * starts below 112 sp (adjustsFontSizeToFit protects very long counts).
 */
export const typeScale = {
  count: 136,
  countFour: 112,
  timer: 40,
  title: 30,
  name: 24,
  body: 19,
  label: 17,
  caption: 16,
  button: 23,
  buttonSmall: 20,
  tab: 16,
} as const;

/** Line heights paired with typeScale so baselines line up everywhere. */
export const leading = {
  title: 36,
  name: 30,
  body: 26,
  label: 24,
  caption: 22,
  button: 30,
  buttonSmall: 26,
  tab: 20,
} as const;

/**
 * Elevation recipe: a close, soft shadow plus a hairline border. Two levels
 * only — raised content and floating chrome.
 */
export const elevation: Record<'card' | 'floating', ViewStyle> = {
  card: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 3,
  },
  floating: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
};
