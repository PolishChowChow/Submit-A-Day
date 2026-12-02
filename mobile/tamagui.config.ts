import { defaultConfig } from '@tamagui/config/v6';
import { createFont, createTamagui } from 'tamagui';

/**
 * Tamagui configuration: the v6 preset plus the app's playful "adventure" look.
 *
 * Style: bright, saturated colors; chunky rounded cards with a thick dark outline (`ink`) and a
 * hard offset shadow (see src/components/ui/chunky.ts); a rounded display font (Fredoka).
 *
 * Colors:
 * - `background`: warm cream (light) / night indigo (dark), the screen itself.
 * - `surface`: cards, header, tab bar. `ink`: outlines and hard shadows. `border-color` is ink
 *   too, so inputs and outlined buttons get the outline everywhere; `divider` is the soft line
 *   between list rows.
 * - `primary` (+ `primary-color` for text on it): coral red, the main action. Use it sparingly.
 * - `success` grass green (progress; `chart-bar` is its 3:1-contrast variant for chart marks), `streak` flame orange, `xp` sunny yellow (levels,
 *   milestones), `danger` errors, `sky` secondary highlights.
 * - `habit-1` … `habit-6`: badge colors, one per habit (see habitColor()).
 *
 * Use these theme keys in components (`backgroundColor="surface"`), never raw hex values,
 * so light and dark mode both work.
 */
const palette = {
  light: {
    background: '#fff6e0',
    'background-hover': '#fffaf0',
    'background-press': '#ffeec2',
    surface: '#ffffff',
    'surface-press': '#fff3d1',
    ink: '#23264a',
    'border-color': '#23264a',
    'border-color-hover': '#23264a',
    'border-color-press': '#23264a',
    'border-color-focus': '#ff4f5e',
    divider: '#efe4c6',
    color: '#23264a',
    'placeholder-color': '#6b6488',
    primary: '#ff4f5e',
    'primary-press': '#e23848',
    'primary-color': '#ffffff',
    success: '#2fb36b',
    'success-muted': '#d6f5e3',
    // Chart bars: success green deepened to reach 3:1 against the white card (#2fb36b is 2.7:1).
    'chart-bar': '#22a05c',
    danger: '#e5383b',
    streak: '#ff8a1c',
    xp: '#ffc93c',
    'xp-muted': '#fff0bf',
    sky: '#4cc9f0',
    'habit-1': '#ff8a8a',
    'habit-2': '#6fd3f5',
    'habit-3': '#8fe0a0',
    'habit-4': '#ffd166',
    'habit-5': '#c3a6f0',
    'habit-6': '#ffad7a',
  },
  dark: {
    background: '#141833',
    'background-hover': '#1b2045',
    'background-press': '#222852',
    surface: '#1f2550',
    'surface-press': '#2a3166',
    ink: '#05061a',
    'border-color': '#05061a',
    'border-color-hover': '#05061a',
    'border-color-press': '#05061a',
    'border-color-focus': '#ff6b78',
    divider: '#2e3570',
    color: '#f4f1ff',
    'placeholder-color': '#a7a3cf',
    primary: '#ff6b78',
    'primary-press': '#ff4f5e',
    'primary-color': '#ffffff',
    success: '#4ade80',
    'success-muted': '#17402b',
    'chart-bar': '#4ade80',
    danger: '#ff7b7b',
    streak: '#ffa94d',
    xp: '#ffd75e',
    'xp-muted': '#4a3d12',
    sky: '#5fd4f5',
    'habit-1': '#ff8a8a',
    'habit-2': '#6fd3f5',
    'habit-3': '#8fe0a0',
    'habit-4': '#ffd166',
    'habit-5': '#c3a6f0',
    'habit-6': '#ffad7a',
  },
} as const;

/**
 * Add the palette to every theme. The base `light` / `dark` themes (and their nested
 * `_levelN` variants) also take over the neutral colors; component sub-themes such as
 * `light_accent` keep their own backgrounds and only gain the new keys.
 */
const BASE_THEME = /^(light|dark)(_level\d)*$/;
type PaletteKey = keyof typeof palette.light;
type Themes = typeof defaultConfig.themes;

const themes = Object.fromEntries(
  Object.entries(defaultConfig.themes).map(([name, theme]) => {
    const colors = name.startsWith('dark') ? palette.dark : palette.light;
    const merged = BASE_THEME.test(name) ? { ...theme, ...colors } : { ...colors, ...theme };
    return [name, merged];
  })
) as { [Name in keyof Themes]: Themes[Name] & Record<PaletteKey, string> };

/**
 * Fredoka: rounded and chunky, loaded at startup in src/app/_layout.tsx (FONT_ASSETS). On iOS and
 * Android each weight is its own font file, so `face` maps fontWeight → file. Sizes and line
 * heights stay the preset's, so layouts don't shift.
 */
const fredokaFace = {
  300: { normal: 'Fredoka_400Regular' },
  400: { normal: 'Fredoka_400Regular' },
  500: { normal: 'Fredoka_500Medium' },
  600: { normal: 'Fredoka_600SemiBold' },
  700: { normal: 'Fredoka_700Bold' },
  800: { normal: 'Fredoka_700Bold' },
  900: { normal: 'Fredoka_700Bold' },
};

const body = createFont({
  ...defaultConfig.fonts.body,
  family: 'Fredoka_400Regular',
  face: fredokaFace,
});

const heading = createFont({
  ...defaultConfig.fonts.heading,
  family: 'Fredoka_700Bold',
  face: fredokaFace,
});

export const config = createTamagui({
  ...defaultConfig,
  themes,
  fonts: { ...defaultConfig.fonts, body, heading },

  // Responsive breakpoints
  media: {
    ...defaultConfig.media,

    // Custom breakpoints go here
    // tablet: { minWidth: 768 },
    // desktop: { minWidth: 1024 },
  },
  settings: {
    ...defaultConfig.settings,
    // The v6 preset only accepts shorthands (`p`, `items`, `text`...). Allow the
    // full names too (`padding`, `alignItems`, `textAlign`), which read better.
    onlyAllowShorthands: false,
  },
});

export type AppTamaguiConfig = typeof config;

/**
 * Enables Tamagui-aware type checking globally.
 * Style props, tokens, themes, etc. are inferred from this configuration.
 */
declare module 'tamagui' {
  interface TamaguiCustomConfig extends AppTamaguiConfig {}
}

export default config;
