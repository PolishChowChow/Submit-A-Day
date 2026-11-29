import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { OAuthAccount, type OAuthProvider } from './oauth-account.entity.js';
import { User, type UserResponse } from './user.entity.js';

export type ProviderIdentity = {
  provider: OAuthProvider;
  providerUserId: string;
  username: string;
};

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(OAuthAccount)
    private readonly accounts: Repository<OAuthAccount>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  findById(id: string) {
    return this.users.findOneBy({ id });
  }

  /** `email` must already be normalized (trimmed, lower-cased). */
  findByEmail(email: string) {
    return this.users.findOneBy({ email });
  }

  existsByEmail(email: string) {
    return this.users.existsBy({ email });
  }

  create(input: { email: string; name: string; passwordHash: string }) {
    return this.users.save(this.users.create(input));
  }

  /** The public user, including what's connected. The only way a user leaves the API. */
  async toResponse(user: User): Promise<UserResponse> {
    const github = await this.findAccountOf(user.id, 'github');
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      hasPassword: user.passwordHash !== null,
      github: github ? { login: github.username } : null,
    };
  }

  // ---- connected provider accounts ------------------------------------------------------

  /** The account at `provider` with that provider-side id, whoever it belongs to. */
  findAccount(provider: OAuthProvider, providerUserId: string) {
    return this.accounts.findOneBy({ provider, providerUserId });
  }

  /** This user's account at `provider`, if connected. */
  findAccountOf(userId: string, provider: OAuthProvider) {
    return this.accounts.findOneBy({ userId, provider });
  }

  /** New password-less user with a connected provider account, both or neither (one transaction). */
  createWithAccount(
    input: { email: string; name: string },
    identity: ProviderIdentity,
  ): Promise<User> {
    return this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(User);
      const user = await users.save(
        users.create({ ...input, passwordHash: null }),
      );
      const accounts = manager.getRepository(OAuthAccount);
      await accounts.save(accounts.create({ ...identity, userId: user.id }));
      return user;
    });
  }

  connectAccount(userId: string, identity: ProviderIdentity) {
    return this.accounts.save(this.accounts.create({ ...identity, userId }));
  }

  /** Keeps the shown username current (e.g. after a GitHub rename). */
  async refreshUsername(account: OAuthAccount, username: string) {
    if (account.username === username) return;
    account.username = username;
    await this.accounts.save(account);
  }

  async disconnectAccount(userId: string, provider: OAuthProvider) {
    await this.accounts.delete({ userId, provider });
  }
}
