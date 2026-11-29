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

  /** The user's tasks in creation order: the order the checklist shows them. */
  list(userId: string) {
    return this.tasks.find({
      where: { userId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  async create(userId: string, title: string) {
    if ((await this.tasks.countBy({ userId })) >= MAX_TASKS_PER_USER) {
      throw new BadRequestException(
        `You can have at most ${MAX_TASKS_PER_USER} tasks.`,
      );
    }
    return this.tasks.save(this.tasks.create({ userId, title }));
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
