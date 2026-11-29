import { ConflictException } from '@nestjs/common';
import { QueryFailedError, type Repository } from 'typeorm';

import type { Task } from '../tasks/task.entity.js';
import type { TasksService } from '../tasks/tasks.service.js';
import type { Day } from './day.entity.js';
import { DaysService } from './days.service.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const TASK: Task = {
  id: '22222222-2222-4222-8222-222222222222',
  userId: USER_ID,
  title: 'Read',
  position: 0,
  createdAt: new Date('2026-11-01T00:00:00Z'),
};

/** What mysql2 throws: an Error with a MySQL error `code`. */
function driverError(code: string, message = code) {
  return Object.assign(new Error(message), { code });
}

function duplicateKeyError() {
  return new QueryFailedError(
    'INSERT INTO `days` ...',
    [],
    driverError('ER_DUP_ENTRY', "Duplicate entry for key 'uq_days_user_date'"),
  );
}

function setup({ dayExists = false } = {}) {
  const days = {
    existsBy: vi.fn().mockResolvedValue(dayExists),
    create: vi.fn((input: Partial<Day>) => input),
    save: vi.fn(async (day: Partial<Day>) => ({ ...day, id: 'saved-day-id' })),
    findOne: vi.fn(async () => ({
      id: 'saved-day-id',
      userId: USER_ID,
      date: '2026-11-25',
      note: null,
      tasks: [],
      createdAt: new Date('2026-11-25T20:00:00Z'),
    })),
  };
  const tasks = { list: vi.fn().mockResolvedValue([TASK]) };
  const service = new DaysService(
    days as unknown as Repository<Day>,
    tasks as unknown as TasksService,
  );
  return { service, days, tasks };
}

describe('DaysService.create: one submission per day', () => {
  const input = { date: '2026-11-25', completedTaskIds: [TASK.id] };

  it('checks for an existing day of this user on this date', async () => {
    const { service, days } = setup();
    await service.create(USER_ID, input);
    expect(days.existsBy).toHaveBeenCalledWith({
      userId: USER_ID,
      date: '2026-11-25',
    });
  });

  it('blocks the submission when that day exists, without saving anything', async () => {
    const { service, days, tasks } = setup({ dayExists: true });

    const error = await service.create(USER_ID, input).catch((e) => e);

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.message).toBe('You already submitted this day.');
    expect(days.save).not.toHaveBeenCalled();
    expect(tasks.list).not.toHaveBeenCalled();
  });

  it('saves when no day exists yet', async () => {
    const { service, days } = setup();
    await expect(service.create(USER_ID, input)).resolves.toMatchObject({
      id: 'saved-day-id',
    });
    expect(days.save).toHaveBeenCalledTimes(1);
  });

  it('blocks a duplicate that raced past the check (unique index) with the same message', async () => {
    // Two requests both see "no day yet", then the second INSERT hits uq_days_user_date.
    const { service, days } = setup();
    days.save.mockRejectedValueOnce(duplicateKeyError());

    const error = await service.create(USER_ID, input).catch((e) => e);

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.message).toBe('You already submitted this day.');
  });

  it('does not disguise other database errors as a duplicate', async () => {
    const { service, days } = setup();
    const lost = new QueryFailedError(
      'INSERT ...',
      [],
      driverError('PROTOCOL_CONNECTION_LOST'),
    );
    days.save.mockRejectedValueOnce(lost);

    await expect(service.create(USER_ID, input)).rejects.toBe(lost);
  });
});
