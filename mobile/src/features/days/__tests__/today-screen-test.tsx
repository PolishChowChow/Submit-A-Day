import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { tasksApi } from '@/features/tasks/api';
import { ApiError, ERROR_MESSAGES } from '@/lib/api/errors';
import { LocalKeys, localStore } from '@/lib/local-store';
import { renderWithProviders } from '@/test-utils/render';

import { daysApi } from '../api';
import { TodayScreen } from '../screens/today-screen';
import type { Day } from '../types';
import { addDays, todayIsoDate } from '../utils';

jest.mock('../api', () => ({
  daysApi: { list: jest.fn(), get: jest.fn(), create: jest.fn() },
}));
jest.mock('@/features/tasks/api', () => ({
  tasksApi: { list: jest.fn(), create: jest.fn(), reorder: jest.fn() },
}));
// The Add habit dialog keeps drafts in device storage: in memory here.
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
const mockNavigation = { push: jest.fn(), navigate: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  router: mockNavigation,
  useRouter: () => mockNavigation,
}));

const listDays = jest.mocked(daysApi.list);
const createDay = jest.mocked(daysApi.create);
const listTasks = jest.mocked(tasksApi.list);
const createTask = jest.mocked(tasksApi.create);
const reorderTasks = jest.mocked(tasksApi.reorder);

const serverDown = () => new ApiError(ERROR_MESSAGES.network, null);
const TASKS = [
  { id: 't1', title: 'Drink water' },
  { id: 't2', title: 'Read 20 pages' },
];

function day(date: string, done: string[]): Day {
  return {
    id: `d-${date}`,
    date,
    createdAt: `${date}T20:00:00.000Z`,
    tasks: TASKS.map((t) => ({
      taskId: t.id,
      title: t.title,
      completed: done.includes(t.id),
    })),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  // clearAllMocks keeps queued mockResolvedValueOnce answers; drop them between tests.
  createTask.mockReset();
  listTasks.mockResolvedValue(TASKS);
});

describe('TodayScreen when the server is down', () => {
  it('shows a "can\'t reach the server" error and recovers on "Try again"', async () => {
    listDays.mockRejectedValueOnce(serverDown()).mockResolvedValue([]);

    await renderWithProviders(<TodayScreen />);

    expect(await screen.findByText("Can't reach the server")).toBeOnTheScreen();
    expect(screen.getByText(ERROR_MESSAGES.network)).toBeOnTheScreen();
    expect(screen.queryByText('Submit a Day')).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Try again'));

    expect(await screen.findByText('Submit a Day')).toBeOnTheScreen();
    expect(screen.getByText('Drink water')).toBeOnTheScreen();
    expect(listDays).toHaveBeenCalledTimes(2);
  });

  it('keeps the checked tasks and shows the error when submitting fails', async () => {
    listDays.mockResolvedValue([]);
    createDay.mockRejectedValueOnce(serverDown());

    await renderWithProviders(<TodayScreen />);

    await fireEvent.press(await screen.findByLabelText('Drink water'));
    await fireEvent.press(screen.getByText('Submit a Day'));

    expect(await screen.findByText(ERROR_MESSAGES.network)).toBeOnTheScreen();
    expect(screen.getByText('Try again')).toBeOnTheScreen();
    expect(screen.getByLabelText('Drink water')).toBeChecked();
    expect(createDay.mock.calls[0]?.[0]).toEqual({
      date: todayIsoDate(),
      completedTaskIds: ['t1'],
    });
  });
});

describe('TodayScreen', () => {
  it('shows "Already done" when today is already submitted', async () => {
    const today = todayIsoDate();
    listDays.mockResolvedValue([day(today, ['t1']), day(addDays(today, -1), [])]);

    await renderWithProviders(<TodayScreen />);

    expect(await screen.findByText('Already done')).toBeOnTheScreen();
    expect(screen.getByText('2-day streak')).toBeOnTheScreen();
    expect(screen.queryByText('Submit a Day')).not.toBeOnTheScreen();
  });

  it('after submitting, still adds habits (several, in a row) for tomorrow, staying on Today', async () => {
    const today = todayIsoDate();
    listDays.mockResolvedValue([day(today, ['t1'])]);
    createTask
      .mockResolvedValueOnce({ id: 't3', title: 'Walk' })
      .mockResolvedValueOnce({ id: 't4', title: 'Stretch' });

    await renderWithProviders(<TodayScreen />);
    await screen.findByText('Already done');

    for (const title of ['Walk', 'Stretch']) {
      await fireEvent.press(screen.getByRole('button', { name: 'Add habit' }));
      await fireEvent.changeText(await screen.findByLabelText('New habit'), title);
      await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
      expect(
        await screen.findByText(`Added "${title}". It's on your checklist from tomorrow.`)
      ).toBeOnTheScreen();
    }

    expect(createTask).toHaveBeenCalledTimes(2);
    // Today's submission is unchanged: still the 2 tasks it was submitted with.
    expect(
      screen.getByText('You submitted today with 1 / 2 tasks. Come back tomorrow!')
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Edit habits' })).toBeOnTheScreen();
    for (const fn of Object.values(mockNavigation)) expect(fn).not.toHaveBeenCalled();
  });

  it('with no habits yet, offers to add one instead of an empty submit', async () => {
    listDays.mockResolvedValue([]);
    listTasks.mockResolvedValue([]);

    await renderWithProviders(<TodayScreen />);

    expect(await screen.findByText(/No habits yet/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add habit' })).toBeOnTheScreen();
    expect(screen.queryByText('Submit a Day')).not.toBeOnTheScreen();
  });

  it('adds the first habit in a dialog, right here, and shows it in the checklist', async () => {
    listDays.mockResolvedValue([]);
    listTasks.mockResolvedValue([]);
    createTask.mockResolvedValue({ id: 't9', title: 'Stretch' });

    await renderWithProviders(<TodayScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add habit' }));
    await fireEvent.changeText(await screen.findByLabelText('New habit'), 'Stretch');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('checkbox', { name: 'Stretch' })).toBeOnTheScreen();
    expect(screen.getByText('Submit a Day')).toBeOnTheScreen();
    expect(screen.queryByLabelText('New habit')).not.toBeOnTheScreen();
    // Stayed on Today: nothing navigated.
    for (const fn of Object.values(mockNavigation)) expect(fn).not.toHaveBeenCalled();
  });

  it('with habits, adds another in a dialog without losing what was ticked', async () => {
    listDays.mockResolvedValue([]);
    createTask.mockResolvedValue({ id: 't3', title: 'Walk' });

    await renderWithProviders(<TodayScreen />);
    await fireEvent.press(await screen.findByLabelText('Drink water'));
    await fireEvent.press(screen.getByRole('button', { name: 'Add habit' }));
    await fireEvent.changeText(await screen.findByLabelText('New habit'), 'Walk');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('checkbox', { name: 'Walk' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Drink water')).toBeChecked();
    expect(screen.getByLabelText('1 of 3 tasks done')).toBeOnTheScreen();
    for (const fn of Object.values(mockNavigation)) expect(fn).not.toHaveBeenCalled();
  });

  it('Edit habits opens the editor right here; a new order shows in the checklist', async () => {
    listDays.mockResolvedValue([]);
    reorderTasks.mockResolvedValue([TASKS[1]!, TASKS[0]!]);

    await renderWithProviders(<TodayScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit habits' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Move Drink water down' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() =>
      expect(screen.getAllByRole('checkbox').map((box) => box.props['aria-label'])).toEqual([
        'Read 20 pages',
        'Drink water',
      ])
    );
    for (const fn of Object.values(mockNavigation)) expect(fn).not.toHaveBeenCalled();
  });
});

describe('TodayScreen keeps your ticks between visits', () => {
  const saved = async () => {
    const raw = await localStore.get(LocalKeys.checklist);
    return raw ? (JSON.parse(raw) as { date: string; taskIds: string[] }) : null;
  };

  beforeEach(() => {
    listDays.mockResolvedValue([]);
  });

  it('saves on the device every time a habit is ticked or unticked', async () => {
    await renderWithProviders(<TodayScreen />);

    await fireEvent.press(await screen.findByLabelText('Drink water'));
    await waitFor(async () =>
      expect(await saved()).toEqual({ date: todayIsoDate(), taskIds: ['t1'] })
    );

    await fireEvent.press(screen.getByLabelText('Read 20 pages'));
    await fireEvent.press(screen.getByLabelText('Drink water'));
    await waitFor(async () =>
      expect(await saved()).toEqual({ date: todayIsoDate(), taskIds: ['t2'] })
    );
  });

  it("restores today's ticks when you come back, without submitting", async () => {
    await localStore.set(
      LocalKeys.checklist,
      JSON.stringify({ date: todayIsoDate(), taskIds: ['t2'] })
    );

    await renderWithProviders(<TodayScreen />);

    await waitFor(() => expect(screen.getByLabelText('Read 20 pages')).toBeChecked());
    expect(screen.getByLabelText('Drink water')).not.toBeChecked();
    expect(screen.getByLabelText('1 of 2 tasks done')).toBeOnTheScreen();
    expect(createDay).not.toHaveBeenCalled();
  });

  it("starts fresh on a new day: yesterday's ticks don't carry over", async () => {
    await localStore.set(
      LocalKeys.checklist,
      JSON.stringify({ date: addDays(todayIsoDate(), -1), taskIds: ['t1', 't2'] })
    );

    await renderWithProviders(<TodayScreen />);

    await screen.findByLabelText('Drink water');
    await waitFor(async () => expect(await saved()).toBeNull());
    expect(screen.getByLabelText('Drink water')).not.toBeChecked();
    expect(screen.getByLabelText('Read 20 pages')).not.toBeChecked();
  });

  it('ignores saved ticks for habits that no longer exist, and never sends them', async () => {
    await localStore.set(
      LocalKeys.checklist,
      JSON.stringify({ date: todayIsoDate(), taskIds: ['t1', 'deleted-habit'] })
    );
    createDay.mockResolvedValue(day(todayIsoDate(), ['t1']));

    await renderWithProviders(<TodayScreen />);

    await waitFor(() => expect(screen.getByLabelText('Drink water')).toBeChecked());
    expect(screen.getByLabelText('1 of 2 tasks done')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Submit a Day'));

    await waitFor(() => expect(createDay).toHaveBeenCalled());
    expect(createDay.mock.calls[0]?.[0]).toEqual({
      date: todayIsoDate(),
      completedTaskIds: ['t1'],
    });
  });

  it('forgets the saved ticks once the day is submitted', async () => {
    await localStore.set(
      LocalKeys.checklist,
      JSON.stringify({ date: todayIsoDate(), taskIds: ['t1'] })
    );
    createDay.mockResolvedValue(day(todayIsoDate(), ['t1']));

    await renderWithProviders(<TodayScreen />);
    await waitFor(() => expect(screen.getByLabelText('Drink water')).toBeChecked());
    await fireEvent.press(screen.getByText('Submit a Day'));

    await waitFor(async () => expect(await saved()).toBeNull());
  });
});
