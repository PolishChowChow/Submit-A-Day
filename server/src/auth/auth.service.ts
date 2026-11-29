import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { isDuplicateKeyError } from '../common/database-errors.js';
import type { User, UserResponse } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import type { SignInDto, SignUpDto } from './dto/auth.dto.js';
import { GitHubClient, type GitHubAuthInput } from './github/github.client.js';
import {
  DUMMY_PASSWORD_HASH,
  hashPassword,
  verifyPassword,
} from './password.js';

/** Matches the mobile app's `AuthResponse`. */
export type AuthResponse = { token: string; user: UserResponse };

export type JwtPayload = { sub: string };

const INVALID_CREDENTIALS = 'Invalid email or password.';
const EMAIL_TAKEN = 'An account with this email already exists.';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly github: GitHubClient,
  ) {}

  async signUp(input: SignUpDto): Promise<AuthResponse> {
    if (await this.users.existsByEmail(input.email)) {
      throw new ConflictException(EMAIL_TAKEN);
    }
    const user = await this.users.create({
      email: input.email,
      name: input.name,
      passwordHash: await hashPassword(input.password),
    });
    return this.issue(user);
  }

  async signIn(input: SignInDto): Promise<AuthResponse> {
    const user = await this.users.findByEmail(input.email);
    // GitHub-only accounts have no password: they fail like a wrong password, in the same time.
    const valid = await verifyPassword(
      input.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!user?.passwordHash || !valid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    return this.issue(user);
  }

  /**
   * Sign in with GitHub, creating the account on first use.
   *
   * Matched ONLY on GitHub's user id. An existing account with the same email is never
   * attached automatically: password sign-up doesn't verify emails, so whoever registered the
   * address first could otherwise take over the GitHub user's account. That user signs in with
   * their password and connects GitHub from Settings (linkGitHub) instead.
   */
  async signInWithGitHub(input: GitHubAuthInput): Promise<AuthResponse> {
    const profile = await this.github.authenticate(input);

    const existing = await this.signInExisting(profile.id, profile.login);
    if (existing) return existing;

    // Normalized here too, like SignUpDto does, so the "email taken" check can't be bypassed by case.
    const email = profile.email?.trim().toLowerCase();
    if (!email) {
      throw new BadRequestException(
        'Your GitHub account has no verified email address. Add one on GitHub and try again.',
      );
    }
    if (await this.users.existsByEmail(email)) {
      throw new ConflictException(
        `${EMAIL_TAKEN} Sign in with your password, then connect GitHub in Settings.`,
      );
    }

    try {
      const user = await this.users.createWithAccount(
        {
          email,
          name: (profile.name ?? profile.login).slice(0, 100),
        },
        {
          provider: 'github',
          providerUserId: profile.id,
          username: profile.login,
        },
      );
      return await this.issue(user);
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      // A simultaneous first sign-in (double tap) created it a moment ago: use that one.
      const raced = await this.signInExisting(profile.id, profile.login);
      if (raced) return raced;
      throw new ConflictException(EMAIL_TAKEN);
    }
  }

  /** Connect a GitHub account to the signed-in user. */
  async linkGitHub(
    userId: string,
    input: GitHubAuthInput,
  ): Promise<UserResponse> {
    const user = await this.requireUser(userId);
    const profile = await this.github.authenticate(input);

    const owner = await this.users.findAccount('github', profile.id);
    if (owner && owner.userId !== user.id) {
      throw new ConflictException(
        'This GitHub account is already connected to another user.',
      );
    }
    if (owner) {
      // Already connected to this user: nothing to do but refresh the login.
      await this.users.refreshUsername(owner, profile.login);
      return this.users.toResponse(user);
    }
    if (await this.users.findAccountOf(user.id, 'github')) {
      throw new ConflictException(
        'Your account is already connected to GitHub. Disconnect it first.',
      );
    }

    try {
      await this.users.connectAccount(user.id, {
        provider: 'github',
        providerUserId: profile.id,
        username: profile.login,
      });
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      throw new ConflictException(
        'This GitHub account is already connected to another user.',
      );
    }
    return this.users.toResponse(user);
  }

  async unlinkGitHub(userId: string): Promise<UserResponse> {
    const user = await this.requireUser(userId);
    if (!(await this.users.findAccountOf(user.id, 'github'))) {
      return this.users.toResponse(user);
    }
    if (!user.passwordHash) {
      throw new BadRequestException(
        "GitHub is the only way to sign in to this account, so it can't be disconnected.",
      );
    }
    await this.users.disconnectAccount(user.id, 'github');
    return this.users.toResponse(user);
  }

  async me(userId: string): Promise<UserResponse> {
    return this.users.toResponse(await this.requireUser(userId));
  }

  /** A valid token whose account is gone: 401, so the app signs out instead of showing an error. */
  private async requireUser(userId: string): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException();
    return user;
  }

  private async signInExisting(
    githubId: string,
    login: string,
  ): Promise<AuthResponse | null> {
    const account = await this.users.findAccount('github', githubId);
    if (!account) return null;
    const user = await this.users.findById(account.userId);
    if (!user) return null;
    await this.users.refreshUsername(account, login);
    return this.issue(user);
  }

  private async issue(user: User): Promise<AuthResponse> {
    const payload: JwtPayload = { sub: user.id };
    return {
      token: await this.jwt.signAsync(payload),
      user: await this.users.toResponse(user),
    };
  }
}
