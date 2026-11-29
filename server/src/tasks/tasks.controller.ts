import { Body, Controller, Get, Post } from '@nestjs/common';

import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { toTaskResponse } from './task.entity.js';
import { TasksService } from './tasks.service.js';

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    return (await this.tasks.list(user.id)).map(toTaskResponse);
  }

  /** Not called by the mobile app yet (it has no "add task" screen); here so tasks can exist. */
  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() body: CreateTaskDto) {
    return toTaskResponse(await this.tasks.create(user.id, body.title));
  }
}
