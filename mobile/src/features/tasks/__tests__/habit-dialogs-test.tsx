import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { ApiError, ERROR_MESSAGES } from '@/lib/api/errors';
import { storage, StorageKeys } from '@/lib/storage';
import { renderWithProviders } from '@/test-utils/render';

import { tasksApi } from '../api';
import { AddHabitDialog } from '../components/add-habit-dialog';
import { EditHabitsDialog } from '../components/edit-habits-dialog';
import type { Task } from '../types';

jest.mock('../api', () => ({
  tasksApi: { list: jest.fn(), create: jest.fn(), remove: jest.fn(), reorder: jest.fn() },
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
const reorderTasks = jest.mocked(tasksApi.reorder);

const TASKS: Task[] = [
  { id: 't1', title: 'Drink water' },
  { id: 't2', title: 'Walk' },
  { id: 't3', title: 'Read' },
];

beforeEach(() => {
  jest.clearAllMocks();
  for (const fn of [createTask, removeTask, reorderTasks]) fn.mockReset();
  mockStorage.clear();
  listTasks.mockResolvedValue(TASKS);
});

/** A screen with an "Open" button for the dialog, like the Today screen. */
function Harness({ dialog }: { dialog: 'add' | 'edit' }) {
  const [open, setOpen] = useState(false);
  const Dialog = dialog === 'add' ? AddHabitDialog : EditHabitsDialog;
  return (
    <>
      <Pressable role="button" aria-label="Open" onPress={() => setOpen(true)}>
        <Text>Open</Text>
      </Pressable>
      <Dialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const open = () => fireEvent.press(screen.getByRole('button', { name: 'Open' }));
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const draft = () => storage.get(StorageKeys.habitDraft);
/** Habit titles in the order the editor shows them. */
const shownOrder = () =>
  screen
    .getAllByRole('button', { name: /^Delete / })
    .map((button) => String(button.props['aria-label']).replace(/^Delete /, ''));

describe('Add habit dialog', () => {
  async function openAdd() {
    await renderWithProviders(<Harness dialog="add" />);
    await open();
    return screen.findByLabelText('New habit');
  }

  it('saves a habit: sent trimmed, closes, no draft left', async () => {
    createTask.mockResolvedValue({ id: 't9', title: 'Stretch' });
    await fireEvent.changeText(await openAdd(), '  Stretch  ');
    await press('Save');

    await waitFor(() => expect(screen.queryByLabelText('New habit')).not.toBeOnTheScreen());
    expect(createTask.mock.calls[0]?.[0]).toEqual({ title: 'Stretch' });
    expect(await draft()).toBeNull();
  });

  it('does not send a blank habit', async () => {
    await fireEvent.changeText(await openAdd(), '   ');
    await press('Save');

    expect(await screen.findByText('Name your habit')).toBeOnTheScreen();
    expect(createTask).not.toHaveBeenCalled();
  });

  it("stays open with the server's message and the text when saving fails", async () => {
    createTask.mockRejectedValue(new ApiError('You can have at most 50 tasks.', 400));
    await fireEvent.changeText(await openAdd(), 'Stretch');
    await press('Save');

    expect(await screen.findByText('You can have at most 50 tasks.')).toBeOnTheScreen();
    expect(screen.getByLabelText('New habit')).toHaveDisplayValue('Stretch');
  });

  it('shows a connection error and lets you retry', async () => {
    createTask
      .mockRejectedValueOnce(new ApiError(ERROR_MESSAGES.network, null))
      .mockResolvedValueOnce({ id: 't9', title: 'Stretch' });
    await fireEvent.changeText(await openAdd(), 'Stretch');
    await press('Save');
    expect(await screen.findByText(ERROR_MESSAGES.network)).toBeOnTheScreen();

    await press('Save');
    await waitFor(() => expect(screen.queryByLabelText('New habit')).not.toBeOnTheScreen());
  });

  it('keeps what you typed on Cancel: stored on the device and filled in next time', async () => {
    await fireEvent.changeText(await openAdd(), 'Meditate');
    await press('Cancel');

    await waitFor(() => expect(screen.queryByLabelText('New habit')).not.toBeOnTheScreen());
    expect(await draft()).toBe('Meditate');

    await open();
    expect(await screen.findByLabelText('New habit')).toHaveDisplayValue('Meditate');
  });

  it('restores a draft saved earlier (e.g. before the app was closed)', async () => {
    await storage.set(StorageKeys.habitDraft, 'Walk the dog');
    const input = await openAdd();
    await waitFor(() => expect(input).toHaveDisplayValue('Walk the dog'));
  });

  it('forgets an emptied draft and clears the last error when reopened', async () => {
    createTask.mockRejectedValue(new ApiError('Something went wrong.', 500));
    await fireEvent.changeText(await openAdd(), 'Old idea');
    await press('Save');
    await screen.findByText('Something went wrong.');

    await fireEvent.changeText(screen.getByLabelText('New habit'), '');
    await press('Cancel');
    await waitFor(async () => expect(await draft()).toBeNull());

    await open();
    expect(await screen.findByLabelText('New habit')).toHaveDisplayValue('');
    expect(screen.queryByText('Something went wrong.')).not.toBeOnTheScreen();
  });
});

describe('Edit habits dialog', () => {
  async function openEdit() {
    await renderWithProviders(<Harness dialog="edit" />);
    await open();
    await screen.findByText('Edit habits');
    await screen.findByText('Drink water');
  }

  it('lists habits in order; the first cannot move up, the last cannot move down', async () => {
    await openEdit();

    expect(shownOrder()).toEqual(['Drink water', 'Walk', 'Read']);
    expect(screen.getByRole('button', { name: 'Move Drink water up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Drink water down' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Move Read down' })).toBeDisabled();
  });

  it('moves a habit and saves the whole new order', async () => {
    reorderTasks.mockResolvedValue([TASKS[1]!, TASKS[0]!, TASKS[2]!]);
    await openEdit();

    await press('Move Drink water down');

    await waitFor(() => expect(shownOrder()).toEqual(['Walk', 'Drink water', 'Read']));
    expect(reorderTasks.mock.calls[0]?.[0]).toEqual(['t2', 't1', 't3']);
  });

  it('puts the order back and says so when saving it fails', async () => {
    reorderTasks.mockRejectedValue(new ApiError(ERROR_MESSAGES.network, null));
    await openEdit();

    await press('Move Read up');

    expect(await screen.findByText(ERROR_MESSAGES.network)).toBeOnTheScreen();
    expect(shownOrder()).toEqual(['Drink water', 'Walk', 'Read']);
  });

  it('asks before deleting; Cancel goes back to the list with nothing deleted', async () => {
    await openEdit();

    await press('Delete Walk');
    expect(await screen.findByText('Delete habit?')).toBeOnTheScreen();
    expect(screen.getByText(/"Walk" will be removed from your daily checklist/)).toBeOnTheScreen();

    await press('Cancel');
    expect(await screen.findByText('Edit habits')).toBeOnTheScreen();
    expect(shownOrder()).toEqual(['Drink water', 'Walk', 'Read']);
    expect(removeTask).not.toHaveBeenCalled();
  });

  it('deletes after confirming and returns to the list', async () => {
    removeTask.mockResolvedValue(undefined);
    await openEdit();

    await press('Delete Walk');
    await screen.findByText('Delete habit?');
    await press('Delete');

    await waitFor(() => expect(shownOrder()).toEqual(['Drink water', 'Read']));
    expect(screen.getByText('Edit habits')).toBeOnTheScreen();
    expect(removeTask.mock.calls[0]?.[0]).toBe('t2');
  });

  it('stays on the confirmation with the error when deleting fails, so Delete retries', async () => {
    removeTask
      .mockRejectedValueOnce(new ApiError(ERROR_MESSAGES.network, null))
      .mockResolvedValueOnce(undefined);
    await openEdit();

    await press('Delete Read');
    await screen.findByText('Delete habit?');
    await press('Delete');
    expect(await screen.findByText(ERROR_MESSAGES.network)).toBeOnTheScreen();
    expect(screen.getByText('Delete habit?')).toBeOnTheScreen();

    await press('Delete');
    await waitFor(() => expect(shownOrder()).toEqual(['Drink water', 'Walk']));
  });

  it('Add habit swaps the editor for the Add habit dialog; saving brings the editor back', async () => {
    createTask.mockResolvedValue({ id: 't4', title: 'Stretch' });
    await openEdit();

    await press('Add habit');
    expect(await screen.findByText('Add a habit')).toBeOnTheScreen();
    // One dialog at a time: the editor is closed while adding.
    expect(screen.queryByText('Edit habits')).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Done' })).not.toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('New habit'), 'Stretch');
    await press('Save');

    expect(await screen.findByText('Edit habits')).toBeOnTheScreen();
    expect(screen.queryByText('Add a habit')).not.toBeOnTheScreen();
    expect(shownOrder()).toEqual(['Drink water', 'Walk', 'Read', 'Stretch']);
  });

  it('cancelling the add brings the editor back and keeps the draft', async () => {
    await openEdit();

    await press('Add habit');
    await fireEvent.changeText(await screen.findByLabelText('New habit'), 'Journal');
    await press('Cancel');

    expect(await screen.findByText('Edit habits')).toBeOnTheScreen();
    expect(screen.queryByText('Add a habit')).not.toBeOnTheScreen();
    expect(await draft()).toBe('Journal');
    expect(createTask).not.toHaveBeenCalled();

    await press('Add habit');
    expect(await screen.findByLabelText('New habit')).toHaveDisplayValue('Journal');
  });

  it('tapping outside (or back / Escape) on the Add habit dialog also returns to the editor', async () => {
    await openEdit();
    await press('Add habit');
    await screen.findByText('Add a habit');

    // Only the open dialog is rendered, so this is the Add habit dialog's backdrop. Tapping it
    // runs the same close handler as Android back and Escape on web.
    await fireEvent.press(screen.getByTestId('dialog-backdrop', { includeHiddenElements: true }));

    expect(await screen.findByText('Edit habits')).toBeOnTheScreen();
    expect(screen.queryByText('Add a habit')).not.toBeOnTheScreen();
  });

  it('Done after adding closes everything', async () => {
    createTask.mockResolvedValue({ id: 't4', title: 'Stretch' });
    await openEdit();
    await press('Add habit');
    await fireEvent.changeText(await screen.findByLabelText('New habit'), 'Stretch');
    await press('Save');
    await screen.findByText('Edit habits');

    await press('Done');
    await waitFor(() => expect(screen.queryByText('Edit habits')).not.toBeOnTheScreen());
    expect(screen.queryByText('Add a habit')).not.toBeOnTheScreen();
  });

  it('Done closes it', async () => {
    await openEdit();
    await press('Done');
    await waitFor(() => expect(screen.queryByText('Edit habits')).not.toBeOnTheScreen());
  });

  it('says so when there are no habits', async () => {
    listTasks.mockResolvedValue([]);
    await renderWithProviders(<Harness dialog="edit" />);
    await open();

    expect(await screen.findByText('Edit habits')).toBeOnTheScreen();
    expect(await screen.findByText(/No habits yet/)).toBeOnTheScreen();
  });
});
