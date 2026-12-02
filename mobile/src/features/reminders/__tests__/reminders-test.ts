import * as Notifications from 'expo-notifications';

import { cancelReminders, syncReminders } from '../notifications';

const mocked = jest.mocked(Notifications);
const now = new Date(2026, 10, 10, 9, 0);

beforeEach(() => {
  jest.clearAllMocks();
  mocked.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true } as never);
  mocked.getAllScheduledNotificationsAsync.mockResolvedValue([
    { identifier: 'evening-reminder-2026-11-09' },
    { identifier: 'someone-elses-notification' },
  ] as never);
});

const scheduledIds = () =>
  mocked.scheduleNotificationAsync.mock.calls.map(([request]) => request.identifier);

describe('syncReminders', () => {
  it('replaces our reminders with 18:00 ones for today and the next 6 days', async () => {
    await expect(syncReminders({ enabled: true, todaySubmitted: false, now })).resolves.toBe(
      'scheduled'
    );

    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'evening-reminder-2026-11-09'
    );
    // Never touches notifications that aren't ours.
    expect(mocked.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith(
      'someone-elses-notification'
    );
    expect(scheduledIds()).toHaveLength(7);
    expect(scheduledIds()[0]).toBe('evening-reminder-2026-11-10');

    const [first] = mocked.scheduleNotificationAsync.mock.calls[0]!;
    expect(first.trigger).toMatchObject({ type: 'date', channelId: 'reminders' });
    const date = (first.trigger as { date: Date }).date;
    expect([date.getDate(), date.getHours(), date.getMinutes()]).toEqual([10, 18, 0]);
    expect(first.content.title).toMatch(/submit your day/i);
  });

  it("doesn't remind about a day that's already submitted", async () => {
    await syncReminders({ enabled: true, todaySubmitted: true, now });
    expect(scheduledIds()).toHaveLength(6);
    expect(scheduledIds()[0]).toBe('evening-reminder-2026-11-11');
  });

  it('creates the Android channel before asking for permission (Android 13 needs one)', async () => {
    mocked.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never);
    await syncReminders({ enabled: true, todaySubmitted: false, now });

    const channelOrder = mocked.setNotificationChannelAsync.mock.invocationCallOrder[0]!;
    const requestOrder = mocked.requestPermissionsAsync.mock.invocationCallOrder[0]!;
    expect(channelOrder).toBeLessThan(requestOrder);
  });

  it('schedules nothing when the user turned reminders off, and removes old ones', async () => {
    await expect(syncReminders({ enabled: false, todaySubmitted: false, now })).resolves.toBe(
      'off'
    );
    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(mocked.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(mocked.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('schedules nothing without permission, and stops asking once the OS says not to', async () => {
    mocked.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false } as never);
    await expect(syncReminders({ enabled: true, todaySubmitted: false, now })).resolves.toBe(
      'denied'
    );
    expect(mocked.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(mocked.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

describe('cancelReminders', () => {
  it('removes only our reminders (e.g. on sign-out)', async () => {
    await cancelReminders();
    expect(mocked.cancelScheduledNotificationAsync.mock.calls).toEqual([
      ['evening-reminder-2026-11-09'],
    ]);
  });
});
