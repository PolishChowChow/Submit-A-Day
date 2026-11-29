import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';

import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator.js';
import { DaysService } from './days.service.js';
import { CreateDayDto } from './dto/create-day.dto.js';

@Controller('days')
export class DaysController {
  constructor(private readonly days: DaysService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.days.list(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.days.get(user.id, id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: CreateDayDto) {
    return this.days.create(user.id, body);
  }
}
