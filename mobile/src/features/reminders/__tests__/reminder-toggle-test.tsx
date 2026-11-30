import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { renderWithProviders } from '@/test-utils/render';

import { syncReminders } from '../notifications';
import { ReminderToggle } from '../components/reminder-toggle';

jest.mock('../notifications', () => ({ syncReminders: jest.fn(async () => 'scheduled') }));
jest.mock('@/features/days/queries', () => ({
  useDaySubmission: () => ({ data: null }),
}));
jest.mock('@/lib/storage', () => {
  const values = new Map<string, string>();
  return {
    StorageKeys: jest.requireActual('@/lib/storage').StorageKeys,
    storage: {
      get: jest.fn(async (key: string) => values.get(key) ?? null),
      set: jest.fn(async (key: string, value: string) => void values.set(key, value)),
      remove: jest.fn(async (key: string) => void values.delete(key)),
    },
  };
});

const sync = jest.mocked(syncReminders);

beforeEach(() => jest.clearAllMocks());

describe('ReminderToggle', () => {
  it('is on by default', async () => {
    await renderWithProviders(<ReminderToggle />);
    expect(await screen.findByRole('switch', { name: 'Evening reminder' })).toBeChecked();
  });

  it('turning it off removes the scheduled reminders', async () => {
    sync.mockResolvedValue('off');
    await renderWithProviders(<ReminderToggle />);

    await fireEvent(
      await screen.findByRole('switch', { name: 'Evening reminder' }),
      'valueChange',
      false
    );

    await waitFor(() =>
      expect(sync).toHaveBeenCalledWith({ enabled: false, todaySubmitted: false })
    );
    expect(screen.getByRole('switch', { name: 'Evening reminder' })).not.toBeChecked();
  });

  it('explains how to fix it when the phone blocks notifications', async () => {
    sync.mockResolvedValue('denied');
    await renderWithProviders(<ReminderToggle />);

    const toggle = await screen.findByRole('switch', { name: 'Evening reminder' });
    await fireEvent(toggle, 'valueChange', false);
    await fireEvent(toggle, 'valueChange', true);

    expect(await screen.findByText(/Notifications are blocked/)).toBeOnTheScreen();
  });
});
