import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useToday } from '@/features/days/hooks/use-today';
import { useDaySubmission } from '@/features/days/queries';
import { storage, StorageKeys } from '@/lib/storage';

import { syncReminders } from './notifications';

const preferenceKey = ['reminders', 'enabled'] as const;

/** Whether the 6 PM reminder is on (stored on the device; on unless the user turned it off). */
export function useRemindersEnabled() {
  return useQuery({
    queryKey: preferenceKey,
    queryFn: async () =>
      (await storage.get(StorageKeys.remindersEnabled).catch(() => null)) !== 'false',
    staleTime: Infinity,
  });
}

export function useSetRemindersEnabled() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (enabled: boolean) => {
      await storage.set(StorageKeys.remindersEnabled, String(enabled)).catch(() => {});
      return enabled;
    },
    onSuccess: (enabled) => queryClient.setQueryData(preferenceKey, enabled),
  });
}

/**
 * Keeps the scheduled reminders in line with reality: on app start, after submitting today, and
 * when the preference changes. Mounted once for signed-in users (src/app/(app)/_layout.tsx).
 */
export function useReminderSync() {
  const today = useToday();
  const submission = useDaySubmission(today);
  const enabled = useRemindersEnabled().data;
  // undefined while loading: don't schedule from a guess.
  const todaySubmitted = submission.data === undefined ? undefined : submission.data !== null;

  useEffect(() => {
    if (enabled === undefined || todaySubmitted === undefined) return;
    // A failure here only means no reminder; the app itself is unaffected.
    void syncReminders({ enabled, todaySubmitted }).catch(() => {});
  }, [enabled, todaySubmitted, today]);
}
