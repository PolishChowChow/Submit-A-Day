import { ArrayMaxSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';

import { MAX_TASKS_PER_USER } from '../tasks.service.js';

export class ReorderTasksDto {
  /** Every one of the user's task ids, in the new checklist order. */
  @IsArray()
  @ArrayMaxSize(MAX_TASKS_PER_USER)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids: string[];
}
