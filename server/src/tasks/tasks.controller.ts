import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';

import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { ReorderTasksDto } from './dto/reorder-tasks.dto.js';
import { toTaskResponse } from './task.entity.js';
import { TasksService } from './tasks.service.js';

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    return (await this.tasks.list(user.id)).map(toTaskResponse);
  }

  /** "Add habit" dialog. */
  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() body: CreateTaskDto) {
    return toTaskResponse(await this.tasks.create(user.id, body.title));
  }

  /** "Edit habits" dialog: reorder (↑ / ↓). Returns the tasks in their new order. */
  @Put('order')
  async reorder(@CurrentUser() user: AuthUser, @Body() body: ReorderTasksDto) {
    return (await this.tasks.reorder(user.id, body.ids)).map(toTaskResponse);
  }

  /** "Edit habits" dialog: delete. Past days keep their copy of the task. */
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.tasks.remove(user.id, id);
  }
}
