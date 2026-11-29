import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ApiError, ERROR_MESSAGES } from '@/lib/api/errors';
import { storage, StorageKeys } from '@/lib/storage';
import { renderWithProviders } from '@/test-utils/render';

import { tasksApi } from '../api';
import { HabitsScreen } from '../screens/habits-screen';

jest.mock('../api', () => ({
  tasksApi: { list: jest.fn(), create: jest.fn(), remove: jest.fn() },
}));

// Device storage (SecureStore / localStorage) as an in-memory map.
jest.mock('@/lib/storage', () => {
  const values = new Map<string, string>();
  return {
    StorageKeys: jest.requireActual('@/lib/storage').StorageKeys,
    storage: {
      get: jest.fn(async (key: string) => values.get(key) ?? null),
      set: jest.fn(async (key: string, value: string) => void values.set(key, value)),
      remove: jest.fn(async (key: string) => void values.delete(key)),
      clear: () => values.clear(),
    },
  };
});
const mockStorage = storage as typeof storage & { clear: () => void };

const listTasks = jest.mocked(tasksApi.list);
const createTask = jest.mocked(tasksApi.create);
const removeTask = jest.mocked(tasksApi.remove);

beforeEach(() => {
  jest.clearAllMocks();
  mockStorage.clear();
  listTasks.mockResolvedValue([{ id: 't1', title: 'Drink water' }]);
});

async function openDialog() {
  await fireEvent.press(await screen.findByRole('button', { name: 'Add habit' }));
  return screen.findByLabelText('New habit');
}

const draft = () => storage.get(StorageKeys.habitDraft);

describe('HabitsScreen', () => {
  it('explains what to do when there are no habits yet', async () => {
    listTasks.mockResolvedValue([]);
    await renderWithProviders(<HabitsScreen />);

    expect(await screen.findByText(/No habits yet/)).toBeOnTheScreen();
  });

  it('deletes a habit', async () => {
    listTasks.mockResolvedValue([
      { id: 't1', title: 'Drink water' },
      { id: 't2', title: 'Walk' },
    ]);
    removeTask.mockResolvedValue(undefined);
    await renderWithProviders(<HabitsScreen />);
    await screen.findByText('Drink water');

    await fireEvent.press(screen.getByRole('button', { name: 'Delete Drink water' }));

    await waitFor(() => expect(screen.queryByText('Drink water')).not.toBeOnTheScreen());
    expect(removeTask.mock.calls[0]?.[0]).toBe('t1');
    expect(screen.getByText('Walk')).toBeOnTheScreen();
  });
});

describe('Add habit dialog', () => {
  it('is closed until "Add habit" is pressed', async () => {
    await renderWithProviders(<HabitsScreen />);
    await screen.findByText('Drink water');

    expect(screen.queryByLabelText('New habit')).not.toBeOnTheScreen();
    expect(await openDialog()).toBeOnTheScreen();
  });

  it('saves a habit: sent trimmed, dialog closes, habit listed, no draft left', async () => {
    createTask.mockResolvedValue({ id: 't2', title: 'Read 20 pages' });
    await renderWithProviders(<HabitsScreen />);

    await fireEvent.changeText(await openDialog(), '  Read 20 pages  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Read 20 pages')).toBeOnTheScreen();
    expect(createTask.mock.calls[0]?.[0]).toEqual({ title: 'Read 20 pages' });
    expect(screen.queryByLabelText('New habit')).not.toBeOnTheScreen();
    expect(await draft()).toBeNull();
  });

  it('does not send a blank habit', async () => {
    await renderWithProviders(<HabitsScreen />);

    await fireEvent.changeText(await openDialog(), '   ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Name your habit')).toBeOnTheScreen();
    expect(createTask).not.toHaveBeenCalled();
  });

  it("stays open with the server's message and the typed text when saving fails", async () => {
    createTask.mockRejectedValue(new ApiError('You can have at most 50 tasks.', 400));
    await renderWithProviders(<HabitsScreen />);

    await fireEvent.changeText(await openDialog(), 'Stretch');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('You can have at most 50 tasks.')).toBeOnTheScreen();
    expect(screen.getByLabelText('New habit')).toHaveDisplayValue('Stretch');
  });

  it('shows a connection error and lets you retry', async () => {
    createTask
      .mockRejectedValueOnce(new ApiError(ERROR_MESSAGES.network, null))
      .mockResolvedValueOnce({ id: 't2', title: 'Stretch' });
    await renderWithProviders(<HabitsScreen />);

    await fireEvent.changeText(await openDialog(), 'Stretch');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(ERROR_MESSAGES.network)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Stretch')).toBeOnTheScreen();
    expect(screen.queryByText(ERROR_MESSAGES.network)).not.toBeOnTheScreen();
  });

  it('keeps what you typed on Cancel: stored on the device and filled in next time', async () => {
    await renderWithProviders(<HabitsScreen />);

    await fireEvent.changeText(await openDialog(), 'Meditate');
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByLabelText('New habit')).not.toBeOnTheScreen());
    expect(await draft()).toBe('Meditate');
    expect(createTask).not.toHaveBeenCalled();

    expect(await openDialog()).toHaveDisplayValue('Meditate');
  });

  it('restores a draft saved earlier (e.g. before the app was closed)', async () => {
    await storage.set(StorageKeys.habitDraft, 'Walk the dog');
    await renderWithProviders(<HabitsScreen />);

    const input = await openDialog();
    await waitFor(() => expect(input).toHaveDisplayValue('Walk the dog'));
  });

  it('forgets an emptied draft and clears the last error when reopened', async () => {
    await storage.set(StorageKeys.habitDraft, 'Old idea');
    createTask.mockRejectedValue(new ApiError('Something went wrong.', 500));
    await renderWithProviders(<HabitsScreen />);

    const input = await openDialog();
    await waitFor(() => expect(input).toHaveDisplayValue('Old idea'));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Something went wrong.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('New habit'), '');
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(async () => expect(await draft()).toBeNull());

    expect(await openDialog()).toHaveDisplayValue('');
    expect(screen.queryByText('Something went wrong.')).not.toBeOnTheScreen();
  });
});
