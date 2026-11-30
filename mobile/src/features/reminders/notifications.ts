import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';

import { toIsoDate } from '@/features/days/utils';

import { planReminderTimes } from './reminder-times';

/**
 * The evening reminder: local notifications scheduled on the phone (no server, no push).
 * One notification per evening for the next few days, each with a predictable id
 * (`evening-reminder-YYYY-MM-DD`), so they can be replaced without touching anything else.
 * Web has no local notifications: see notifications.web.ts.
 */
const ID_PREFIX = 'evening-reminder-';
const CHANNEL_ID = 'reminders';

export type ReminderSyncResult = 'scheduled' | 'off' | 'denied';

/** Show the reminder even if the app happens to be open at 18:00. Call once at startup. */
export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Removes our scheduled reminders (and only ours), e.g. on sign-out. */
export async function cancelReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((request) => request.identifier.startsWith(ID_PREFIX))
      .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier))
  );
}

/** Asks for permission once; respects "don't ask again". */
async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * Brings the scheduled reminders in line with the current state: replaces ours with one at
 * 18:00 for each of the next days, skipping today once it's submitted. Safe to call often.
 */
export async function syncReminders({
  enabled,
  todaySubmitted,
  now = new Date(),
}: {
  enabled: boolean;
  todaySubmitted: boolean;
  now?: Date;
}): Promise<ReminderSyncResult> {
  await cancelReminders();
  if (!enabled) return 'off';

  // Android 13+ only shows the permission prompt once a channel exists. (No-op on iOS.)
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Daily reminder',
    importance: AndroidImportance.DEFAULT,
  });
  if (!(await ensurePermission())) return 'denied';

  for (const time of planReminderTimes({ now, todaySubmitted })) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${ID_PREFIX}${toIsoDate(time)}`,
      content: {
        title: 'Time to submit your day! 🌱',
        body: 'Tick off your habits and keep your streak going.',
      },
      // Best effort: Android may deliver a few minutes late to save battery, which is fine for
      // a habit reminder (exact alarms need a permission Android 14 denies by default).
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: time,
        channelId: CHANNEL_ID,
      },
    });
  }
  return 'scheduled';
}
