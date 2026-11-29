import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

import { Day } from './day.entity.js';

/**
 * One task as it stood on a submitted day. `title` is a copy, so renaming a task later doesn't
 * rewrite history. `taskId` has no foreign key on purpose: deleting a task keeps past days intact.
 */
@Entity('day_tasks')
@Index(['dayId', 'position'])
export class DayTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'char', length: 36 })
  dayId: string;

  @ManyToOne(() => Day, (day) => day.tasks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dayId' })
  day?: Relation<Day>;

  @Column({ type: 'char', length: 36 })
  taskId: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'boolean' })
  completed: boolean;

  /** Checklist order on that day. */
  @Column({ type: 'smallint', unsigned: true })
  position: number;
}
