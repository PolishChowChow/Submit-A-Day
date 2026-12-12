import {
  Fredoka_400Regular,
  Fredoka_500Medium,
  Fredoka_600SemiBold,
  Fredoka_700Bold,
  useFonts,
} from '@expo-google-fonts/fredoka';
import { SplashScreen, Stack } from 'expo-router';
import { useEffect } from 'react';

import { useAuth } from '@/features/auth';
import { configureNotificationHandler } from '@/features/reminders';
import { registerServiceWorker } from '@/lib/pwa/register-service-worker';
import { AppProviders } from '@/providers/app-providers';
import { useAppTheme } from '@/theme';

// Keep the splash screen up until the session, theme preference and font are ready.
SplashScreen.preventAutoHideAsync();

// The 6 PM reminder shows even when the app is open at that moment.
configureNotificationHandler();

/** The app font (see `fonts` in tamagui.config.ts). Names must match its `face` map. */
const FONT_ASSETS = { Fredoka_400Regular, Fredoka_500Medium, Fredoka_600SemiBold, Fredoka_700Bold };

export default function RootLayout() {
  // Web (production): the PWA's offline shell. No-op elsewhere.
  useEffect(() => {
    registerServiceWorker();
  }, []);

  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}

/**
 * Chooses the route group from the auth state:
 * - signed out → (auth)  sign-in, sign-up
 * - signed in  → (app)   tabs and everything behind login
 * When the state changes, Expo Router moves to the allowed group automatically.
 *
 * `redirectTo` is REQUIRED here. Without it a blocked route falls back to the first
 * allowed sibling by its file path, i.e. the group itself (`/(auth)`, `/(app)`), and a
 * group has no screen of its own, so that renders a 404. Always point at a real URL.
 */
function RootNavigator() {
  const { status } = useAuth();
  const theme = useAppTheme();
  // A font that fails to load isn't fatal: text falls back to the system font.
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const isReady = status !== 'loading' && theme.isReady && (fontsLoaded || fontError !== null);

  useEffect(() => {
    if (isReady) SplashScreen.hideAsync();
  }, [isReady]);

  if (!isReady) return null;

  const isSignedIn = status === 'signedIn';

  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Stack.Protected guard={isSignedIn} redirectTo="/sign-in">
        <Stack.Screen name="(app)" />
      </Stack.Protected>

      <Stack.Protected guard={!isSignedIn} redirectTo="/">
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      {/* GitHub's OAuth redirect: reachable signed in (connect) and signed out (sign in). */}
      <Stack.Screen name="oauth/github" />

      <Stack.Screen name="+not-found" options={{ headerShown: true, title: 'Not found' }} />
    </Stack>
  );
}
