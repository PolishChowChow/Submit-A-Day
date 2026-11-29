import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../../config/env.js';

/** What we keep from GitHub. `id` is GitHub's stable numeric user id, as a string. */
export type GitHubProfile = {
  id: string;
  login: string;
  name: string | null;
  /** A verified email (primary preferred), lower-cased; `null` if GitHub has none we may use. */
  email: string | null;
};

export type GitHubAuthInput = {
  /** The authorization code GitHub redirected the app back with. */
  code: string;
  /** The redirect URL the app used; GitHub requires the same one for the exchange. */
  redirectUri: string;
  /** PKCE verifier matching the code_challenge the app sent to GitHub. */
  codeVerifier: string;
};

type GitHubEmail = { email: string; primary: boolean; verified: boolean };

const TOKEN_URL = 'https://github.com/login/oauth/access_token';
const API_URL = 'https://api.github.com';
const TIMEOUT_MS = 10_000;

const FAILED = 'GitHub sign-in failed or expired. Try again.';
const UNAVAILABLE = 'GitHub is not responding. Try again in a moment.';

/**
 * Server half of the OAuth authorization-code flow with PKCE. The app opens GitHub, gets a code,
 * and sends it here; this exchanges it using the client secret (which never leaves the server)
 * and reads who the user is. GitHub's access token is used for these two reads and then dropped:
 * it is never stored or returned.
 */
@Injectable()
export class GitHubClient {
  private readonly logger = new Logger(GitHubClient.name);

  constructor(private readonly config: ConfigService<Env, true>) {}

  async authenticate(input: GitHubAuthInput): Promise<GitHubProfile> {
    // Always present: validateEnv refuses to start the server without it.
    const github = this.config.get('GITHUB', { infer: true });
    // GitHub checks this too; failing early gives a clear message for a misconfigured app.
    if (!github.redirectUris.includes(input.redirectUri)) {
      throw new BadRequestException(
        'This redirect URL is not allowed for GitHub sign-in.',
      );
    }

    const accessToken = await this.exchangeCode(input, github);
    const [user, emails] = await Promise.all([
      this.api<{ id: number; login: string; name: string | null }>(
        '/user',
        accessToken,
      ),
      this.readEmails(accessToken),
    ]);

    const verified = emails.filter((e) => e.verified);
    const email = verified.find((e) => e.primary) ?? verified[0];
    return {
      id: String(user.id),
      login: user.login,
      name: user.name?.trim() || null,
      email: email ? email.email.trim().toLowerCase() : null,
    };
  }

  private async exchangeCode(
    input: GitHubAuthInput,
    github: Env['GITHUB'],
  ): Promise<string> {
    const res = await this.fetch(TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'Submit-A-Day-API',
      },
      body: JSON.stringify({
        client_id: github.clientId,
        client_secret: github.clientSecret,
        code: input.code,
        redirect_uri: input.redirectUri,
        code_verifier: input.codeVerifier,
      }),
    });
    if (!res.ok) {
      this.logger.warn(`Token exchange failed: HTTP ${res.status}`);
      throw new BadGatewayException(UNAVAILABLE);
    }
    // A bad, expired, reused or mismatched code comes back as 200 with an `error` field.
    const body = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
    };
    if (!body.access_token) {
      this.logger.warn(`Token exchange rejected: ${body.error ?? 'no token'}`);
      throw new BadRequestException(FAILED);
    }
    return body.access_token;
  }

  /** Needs the `user:email` scope (OAuth App) or the "Email addresses" permission (GitHub App). */
  private async readEmails(accessToken: string): Promise<GitHubEmail[]> {
    const res = await this.fetch(`${API_URL}/user/emails`, {
      headers: this.apiHeaders(accessToken),
    });
    if (res.status === 403 || res.status === 404) {
      this.logger.warn(
        'Cannot read GitHub emails: grant the user:email scope / "Email addresses" permission',
      );
      return [];
    }
    if (!res.ok) throw new BadGatewayException(UNAVAILABLE);
    return (await res.json()) as GitHubEmail[];
  }

  private async api<T>(path: string, accessToken: string): Promise<T> {
    const res = await this.fetch(`${API_URL}${path}`, {
      headers: this.apiHeaders(accessToken),
    });
    if (!res.ok) {
      this.logger.warn(`GET ${path} failed: HTTP ${res.status}`);
      throw new BadGatewayException(UNAVAILABLE);
    }
    return (await res.json()) as T;
  }

  private apiHeaders(accessToken: string) {
    return {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2026-03-10',
      // GitHub rejects REST requests without a User-Agent.
      'User-Agent': 'Submit-A-Day-API',
    };
  }

  /** fetch with a timeout; a network failure or timeout becomes a 502. */
  private async fetch(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(
        `${url} unreachable: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new BadGatewayException(UNAVAILABLE);
    }
  }
}
