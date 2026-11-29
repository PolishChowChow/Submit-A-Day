import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { TasksModule } from '../tasks/tasks.module.js';
import { DayTask } from './day-task.entity.js';
import { Day } from './day.entity.js';
import { DaysController } from './days.controller.js';
import { DaysService } from './days.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Day, DayTask]), TasksModule],
  controllers: [DaysController],
  providers: [DaysService],
})
export class DaysModule {}
