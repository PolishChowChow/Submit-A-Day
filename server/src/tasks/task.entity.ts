import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

import { User } from '../users/user.entity.js';

/** A recurring task the user wants to complete every day. */
@Entity('tasks')
@Index(['userId', 'createdAt'])
export class Task {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'char', length: 36 })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: Relation<User>;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  // Microsecond precision (TypeORM's MySQL default, matching CURRENT_TIMESTAMP(6)) keeps creation order stable.
  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt: Date;
}

export type TaskResponse = { id: string; title: string };

export function toTaskResponse(task: Task): TaskResponse {
  return { id: task.id, title: task.title };
}
