import { useState } from 'react';
import { Platform, Switch } from 'react-native';
import { Paragraph, SizableText, useTheme, XStack, YStack } from 'tamagui';

import { ChunkyCard } from '@/components/ui';
import { useToday } from '@/features/days/hooks/use-today';
import { useDaySubmission } from '@/features/days/queries';

import { syncReminders, type ReminderSyncResult } from '../notifications';
import { REMINDER_HOUR } from '../reminder-times';
import { useRemindersEnabled, useSetRemindersEnabled } from '../use-reminders';

/**
 * Settings → "Evening reminder": on/off for the 6 PM nudge. Turning it on is when the phone asks
 * for notification permission; if notifications are blocked, says where to allow them.
 * Hidden on web (no local notifications there).
 */
export function ReminderToggle() {
  const theme = useTheme();
  const enabled = useRemindersEnabled().data;
  const setEnabled = useSetRemindersEnabled();
  const submission = useDaySubmission(useToday());
  const [result, setResult] = useState<ReminderSyncResult | null>(null);

  if (Platform.OS === 'web' || enabled === undefined) return null;

  const change = async (next: boolean) => {
    await setEnabled.mutateAsync(next);
    const outcome = await syncReminders({
      enabled: next,
      todaySubmitted: submission.data != null,
    }).catch(() => null);
    setResult(outcome);
  };

  return (
    <ChunkyCard gap="2">
      <XStack alignItems="center" gap="3">
        <YStack flex={1}>
          <SizableText fontFamily="heading" size="5" fontWeight="700">
            Evening reminder
          </SizableText>
          <Paragraph size="2" color="placeholder-color">
            A nudge at {REMINDER_HOUR}:00 if today isn&apos;t submitted yet.
          </Paragraph>
        </YStack>
        <Switch
          value={enabled}
          onValueChange={(next) => void change(next)}
          aria-label="Evening reminder"
          trackColor={{ true: theme.success?.val, false: theme.divider?.val }}
          thumbColor={theme.surface?.val}
        />
      </XStack>
      {result === 'denied' ? (
        <Paragraph size="2" color="danger">
          Notifications are blocked for this app. Allow them in your phone&apos;s settings, then
          turn this on again.
        </Paragraph>
      ) : null}
    </ChunkyCard>
  );
}
