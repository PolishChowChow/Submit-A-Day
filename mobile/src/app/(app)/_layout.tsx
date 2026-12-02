import { Stack } from 'expo-router';

import { useReminderSync } from '@/features/reminders';
import { useNavigationStyles } from '@/theme';

/** Routes behind login (guarded in src/app/_layout.tsx). Tabs plus pushed detail screens. */
export const unstable_settings = {
  anchor: '(tabs)',
};

export default function AppLayout() {
  const nav = useNavigationStyles();
  // Signed in: keep the 6 PM reminders scheduled (skips days already submitted).
  useReminderSync();
  return (
    <Stack screenOptions={nav.header}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="days/[id]" options={{ title: 'Day', headerBackTitle: 'Back' }} />
    </Stack>
  );
}
