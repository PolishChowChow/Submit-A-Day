import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

import { MAX_TASKS_PER_USER } from '../../tasks/tasks.service.js';

/** Mirrors the mobile app's `CreateDayInput`. */
export class CreateDayDto {
  // Matches pins the shape; IsISO8601 strict rejects impossible dates such as 2026-02-30.
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  @IsISO8601({ strict: true }, { message: 'date must be a real calendar date' })
  date: string;

  @IsArray()
  @ArrayMaxSize(MAX_TASKS_PER_USER)
  @IsUUID('all', { each: true })
  completedTaskIds: string[];

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(1000)
  note?: string;
}
