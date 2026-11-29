import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  type Relation,
} from 'typeorm';

import { User } from './user.entity.js';

/** Sign-in providers a user can connect. Add one here (and a client in auth/) to support more. */
export type OAuthProvider = 'github';

/**
 * A user's account at an external sign-in provider. Matched on the provider's own stable id,
 * never on email or username: those can change, and an email match proves nothing (see
 * AuthService.signInWithGitHub).
 */
@Entity('oauth_accounts')
// One user per provider account...
@Unique('uq_oauth_provider_account', ['provider', 'providerUserId'])
// ...and at most one account per provider per user.
@Unique('uq_oauth_user_provider', ['userId', 'provider'])
export class OAuthAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'char', length: 36 })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: Relation<User>;

  @Column({ type: 'varchar', length: 20 })
  provider: OAuthProvider;

  /** The provider's user id (GitHub: numeric id as a string). */
  @Column({ type: 'varchar', length: 64 })
  providerUserId: string;

  /** Display only (GitHub login); refreshed on every sign-in. */
  @Column({ type: 'varchar', length: 100 })
  username: string;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt: Date;
}
