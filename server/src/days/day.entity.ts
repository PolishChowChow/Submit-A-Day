import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  type Relation,
} from 'typeorm';

import { User } from '../users/user.entity.js';
import { DayTask } from './day-task.entity.js';

/** One submission per user per calendar date: the unique key is what makes a second one a 409. */
@Entity('days')
@Unique('uq_days_user_date', ['userId', 'date'])
export class Day {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'char', length: 36 })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: Relation<User>;

  /** `YYYY-MM-DD` in the user's own calendar (the client decides what "today" is). */
  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @OneToMany(() => DayTask, (task) => task.day, { cascade: ['insert'] })
  tasks: Relation<DayTask>[];

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt: Date;
}
