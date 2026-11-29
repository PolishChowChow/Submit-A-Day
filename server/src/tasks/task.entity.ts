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
// Keep (userId, createdAt): existing databases use it to back the userId foreign key, so MySQL
// refuses to drop it (ER_DROP_INDEX_FK), and DB_SYNCHRONIZE drops old indexes before adding new.
@Index(['userId', 'createdAt'])
// Checklist order: WHERE userId ORDER BY position.
@Index(['userId', 'position'])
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

  /**
   * Checklist order, set by PUT /tasks/order; new tasks go last. Ties (e.g. rows from before this
   * column existed, all 0) fall back to creation order.
   */
  @Column({ type: 'smallint', unsigned: true, default: 0 })
  position: number;

  // Microsecond precision (TypeORM's MySQL default, matching CURRENT_TIMESTAMP(6)) keeps creation order stable.
  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt: Date;
}

export type TaskResponse = { id: string; title: string };

export function toTaskResponse(task: Task): TaskResponse {
  return { id: task.id, title: task.title };
}
