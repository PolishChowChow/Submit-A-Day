import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Task } from './task.entity.js';

/** Keeps one user's checklist (and each day's snapshot of it) to a sane size. */
export const MAX_TASKS_PER_USER = 50;

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
  ) {}

  /** The user's tasks in checklist order (their chosen order, then creation order). */
  list(userId: string) {
    return this.tasks.find({
      where: { userId },
      order: { position: 'ASC', createdAt: 'ASC', id: 'ASC' },
    });
  }

  async create(userId: string, title: string) {
    const existing = await this.list(userId);
    if (existing.length >= MAX_TASKS_PER_USER) {
      throw new BadRequestException(
        `You can have at most ${MAX_TASKS_PER_USER} tasks.`,
      );
    }
    // Last in the checklist. Two adds at the same moment may share a position; creation order
    // then decides, which is still "at the end".
    const position = Math.max(-1, ...existing.map((task) => task.position)) + 1;
    return this.tasks.save(this.tasks.create({ userId, title, position }));
  }

  /**
   * Saves the checklist order. `ids` must be every one of the user's tasks, each exactly once:
   * anything else (stale list, someone else's task) is refused rather than half-applied.
   */
  async reorder(userId: string, ids: string[]) {
    const tasks = await this.list(userId);
    const byId = new Map(tasks.map((task) => [task.id, task]));
    const complete =
      ids.length === tasks.length &&
      new Set(ids).size === ids.length &&
      ids.every((id) => byId.has(id));
    if (!complete) {
      throw new BadRequestException(
        'The new order must list each of your tasks exactly once. Refresh and try again.',
      );
    }
    const reordered = ids.map((id, position) =>
      Object.assign(byId.get(id)!, { position }),
    );
    // One save for all rows: TypeORM wraps it in a transaction.
    await this.tasks.save(reordered);
    return reordered;
  }

  /**
   * Removes the task from the checklist. Days already submitted keep it: their day_tasks rows
   * hold a copy of the title and no foreign key to tasks.
   */
  async remove(userId: string, id: string) {
    // Scoped to the owner: someone else's task is a 404, like one that doesn't exist.
    const { affected } = await this.tasks.delete({ id, userId });
    if (!affected) throw new NotFoundException('Task not found.');
  }
}
