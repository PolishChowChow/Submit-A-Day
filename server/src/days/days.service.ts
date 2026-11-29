import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { isDuplicateKeyError } from '../common/database-errors.js';
import { TasksService } from '../tasks/tasks.service.js';
import { Day } from './day.entity.js';
import type { CreateDayDto } from './dto/create-day.dto.js';

const ALREADY_SUBMITTED = 'You already submitted this day.';

/** Matches the mobile app's `Day` type. */
export type DayResponse = {
  id: string;
  date: string;
  tasks: { taskId: string; title: string; completed: boolean }[];
  note?: string;
  createdAt: string;
};

export function toDayResponse(day: Day): DayResponse {
  return {
    id: day.id,
    date: day.date,
    tasks: [...(day.tasks ?? [])]
      .sort((a, b) => a.position - b.position)
      .map(({ taskId, title, completed }) => ({ taskId, title, completed })),
    ...(day.note ? { note: day.note } : {}),
    createdAt: day.createdAt.toISOString(),
  };
}

@Injectable()
export class DaysService {
  constructor(
    @InjectRepository(Day) private readonly days: Repository<Day>,
    private readonly tasks: TasksService,
  ) {}

  /** Newest first, as the mobile app expects. */
  async list(userId: string): Promise<DayResponse[]> {
    const days = await this.days.find({
      where: { userId },
      relations: { tasks: true },
      order: { date: 'DESC' },
    });
    return days.map(toDayResponse);
  }

  async get(userId: string, id: string): Promise<DayResponse> {
    // Scoped to the user: someone else's day is "not found", not "forbidden", so ids don't leak.
    const day = await this.days.findOne({
      where: { id, userId },
      relations: { tasks: true },
    });
    if (!day) throw new NotFoundException('Day not found.');
    return toDayResponse(day);
  }

  /**
   * One submission per user per date. The `existsBy` check answers the usual case; the
   * `uq_days_user_date` unique index stops two requests that pass the check at the same moment
   * (double tap, two devices). Both paths give the user the same 409.
   */
  async create(userId: string, input: CreateDayDto): Promise<DayResponse> {
    if (await this.days.existsBy({ userId, date: input.date })) {
      throw new ConflictException(ALREADY_SUBMITTED);
    }

    const tasks = await this.tasks.list(userId);
    const known = new Set(tasks.map((task) => task.id));
    const completed = new Set(input.completedTaskIds);
    if ([...completed].some((id) => !known.has(id))) {
      throw new BadRequestException(
        'completedTaskIds contains a task that is not yours.',
      );
    }

    // The snapshot holds every current task, done or not: the server fills in the rest.
    const day = this.days.create({
      userId,
      date: input.date,
      note: input.note || null,
      tasks: tasks.map((task, position) => ({
        taskId: task.id,
        title: task.title,
        completed: completed.has(task.id),
        position,
      })),
    });

    let saved: Day;
    try {
      saved = await this.days.save(day);
    } catch (error) {
      // The only unique key a new day can break is (userId, date).
      if (isDuplicateKeyError(error))
        throw new ConflictException(ALREADY_SUBMITTED);
      throw error;
    }
    // Re-read so createdAt and the task rows come from the database, not from memory.
    return this.get(userId, saved.id);
  }
}
