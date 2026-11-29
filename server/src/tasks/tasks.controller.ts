import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';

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

  /** Habits screen: "Add". */
  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() body: CreateTaskDto) {
    return toTaskResponse(await this.tasks.create(user.id, body.title));
  }

  /** Habits screen: "Delete". Past days keep their copy of the task. */
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.tasks.remove(user.id, id);
  }
}
