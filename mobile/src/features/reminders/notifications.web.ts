/** Web: browsers can't schedule local notifications through expo-notifications. All no-ops. */
export type ReminderSyncResult = 'scheduled' | 'off' | 'denied';

export function configureNotificationHandler() {}

export async function cancelReminders(): Promise<void> {}

export async function syncReminders(_options: {
  enabled: boolean;
  todaySubmitted: boolean;
  now?: Date;
}): Promise<ReminderSyncResult> {
  return 'off';
}
