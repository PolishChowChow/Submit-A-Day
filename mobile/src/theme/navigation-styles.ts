import type { TextStyle, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from 'tamagui';

/** Font files loaded in src/app/_layout.tsx (see FONT_ASSETS). */
export const FONT = {
  heading: 'Fredoka_700Bold',
  label: 'Fredoka_600SemiBold',
} as const;

/**
 * Header and tab bar styling in the app's chunky look: rounded display font for titles and tab
 * labels, a thick ink line under headers and above the tab bar. Colors come from the theme, so
 * light and dark both work (React Navigation's own colors are set in theme-provider.tsx).
 */
export function useNavigationStyles() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const ink = theme.ink?.val;

  const headerTitleStyle: TextStyle = { fontFamily: FONT.heading, fontSize: 20 };
  const headerStyle: ViewStyle = {
    backgroundColor: theme.surface?.val,
    borderBottomWidth: 3,
    borderBottomColor: ink,
  };

  return {
    /** For <Stack screenOptions> and <Tabs screenOptions>. */
    header: { headerTitleStyle, headerStyle, headerShadowVisible: false },
    /** Tab-bar only options for <Tabs screenOptions>. */
    tabBar: {
      tabBarActiveTintColor: theme.primary?.val,
      tabBarInactiveTintColor: theme['placeholder-color']?.val,
      tabBarLabelStyle: {
        fontFamily: FONT.label,
        fontSize: 12,
        lineHeight: 18,
        marginTop: 2,
        // The label box clips (overflow: hidden, for long labels). Never let the icon squeeze it
        // below one line, and leave room inside it for Fredoka's descenders (y, g) on web.
        flexShrink: 0,
        paddingBottom: 3,
      } satisfies TextStyle,
      // Explicit height: the 3px border and Fredoka's taller line box would otherwise clip the
      // labels. The bottom safe-area inset (home indicator) comes on top.
      tabBarStyle: {
        backgroundColor: theme.surface?.val,
        borderTopWidth: 3,
        borderTopColor: ink,
        height: 70 + insets.bottom,
        paddingTop: 6,
        paddingBottom: 8 + insets.bottom,
      } satisfies ViewStyle,
    },
  };
}
