import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Stored lower-cased, so the unique index is effectively case-insensitive. */
  @Column({ type: 'varchar', length: 254, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  /**
   * `null` for an account created through GitHub: it can only sign in with GitHub.
   * Never returned by the API: responses go through UsersService.toResponse.
   */
  @Column({ type: 'varchar', length: 255, nullable: true })
  passwordHash: string | null;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt: Date;
}

/** The public shape of a user, as the mobile app's `User` type expects it. */
export type UserResponse = {
  id: string;
  email: string;
  name: string;
  /** False for GitHub-only accounts (they can't disconnect GitHub). */
  hasPassword: boolean;
  /** The connected GitHub account, if any. */
  github: { login: string } | null;
};
