import { BadGatewayException, BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';

import type { Env } from '../../config/env.js';
import { GitHubClient } from './github.client.js';

const GITHUB: Env['GITHUB'] = {
  clientId: 'client-id',
  clientSecret: 'client-secret',
  redirectUris: ['mobile://oauth/github', 'http://localhost:8081/oauth/github'],
};
const INPUT = {
  code: 'the-code',
  redirectUri: 'mobile://oauth/github',
  codeVerifier: 'v'.repeat(43),
};

function client(github: Env['GITHUB'] = GITHUB) {
  const config = { get: () => github } as unknown as ConfigService<Env, true>;
  return new GitHubClient(config);
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

type Route = (init?: RequestInit) => Response | Promise<Response>;

/** Stubs global fetch with one handler per URL; records every call. */
function stubGitHub(routes: Partial<Record<string, Route>>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const route = routes[String(url)];
    if (!route) throw new Error(`unexpected fetch ${String(url)}`);
    return route(init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

const TOKEN_URL = 'https://github.com/login/oauth/access_token';
const USER_URL = 'https://api.github.com/user';
const EMAILS_URL = 'https://api.github.com/user/emails';

function happyRoutes(
  overrides: Partial<Record<string, Route>> = {},
): Partial<Record<string, Route>> {
  return {
    [TOKEN_URL]: () =>
      json({ access_token: 'gho_token', token_type: 'bearer', scope: '' }),
    [USER_URL]: () =>
      json({ id: 583231, login: 'octocat', name: 'The Octocat' }),
    [EMAILS_URL]: () =>
      json([
        {
          email: 'old@example.com',
          primary: false,
          verified: true,
          visibility: null,
        },
        {
          email: 'Octo@GitHub.com',
          primary: true,
          verified: true,
          visibility: 'private',
        },
      ]),
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GitHubClient.authenticate', () => {
  it('exchanges the code with the client secret and PKCE verifier, then reads the profile', async () => {
    const calls = stubGitHub(happyRoutes());

    const profile = await client().authenticate(INPUT);

    expect(profile).toEqual({
      id: '583231',
      login: 'octocat',
      name: 'The Octocat',
      email: 'octo@github.com',
    });

    const exchange = calls.find((c) => c.url === TOKEN_URL)!;
    expect(exchange.init?.method).toBe('POST');
    expect(JSON.parse(exchange.init?.body as string)).toEqual({
      client_id: 'client-id',
      client_secret: 'client-secret',
      code: 'the-code',
      redirect_uri: 'mobile://oauth/github',
      code_verifier: INPUT.codeVerifier,
    });
    expect(exchange.init?.headers).toMatchObject({
      Accept: 'application/json',
    });

    for (const url of [USER_URL, EMAILS_URL]) {
      const call = calls.find((c) => c.url === url)!;
      expect(call.init?.headers).toMatchObject({
        Authorization: 'Bearer gho_token',
        Accept: 'application/vnd.github+json',
        'User-Agent': expect.any(String),
      });
    }
  });

  it('uses only a verified email, preferring the primary one', async () => {
    stubGitHub(
      happyRoutes({
        [EMAILS_URL]: () =>
          json([
            {
              email: 'primary@example.com',
              primary: true,
              verified: false,
              visibility: null,
            },
            {
              email: 'backup@example.com',
              primary: false,
              verified: true,
              visibility: null,
            },
          ]),
      }),
    );
    expect((await client().authenticate(INPUT)).email).toBe(
      'backup@example.com',
    );

    stubGitHub(
      happyRoutes({
        [EMAILS_URL]: () =>
          json([
            {
              email: 'x@example.com',
              primary: true,
              verified: false,
              visibility: null,
            },
          ]),
      }),
    );
    expect((await client().authenticate(INPUT)).email).toBeNull();
  });

  it('treats an unreadable email list (e.g. a GitHub App without the email permission) as no email', async () => {
    stubGitHub(
      happyRoutes({ [EMAILS_URL]: () => json({ message: 'Forbidden' }, 403) }),
    );
    expect((await client().authenticate(INPUT)).email).toBeNull();
  });

  it('turns an empty GitHub name into null', async () => {
    stubGitHub(
      happyRoutes({
        [USER_URL]: () => json({ id: 1, login: 'x', name: '  ' }),
      }),
    );
    expect((await client().authenticate(INPUT)).name).toBeNull();
  });

  it('rejects a redirect URI that is not configured, before calling GitHub', async () => {
    const calls = stubGitHub(happyRoutes());
    const error = await client()
      .authenticate({ ...INPUT, redirectUri: 'https://evil.example/cb' })
      .catch((e) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.message).toBe(
      'This redirect URL is not allowed for GitHub sign-in.',
    );
    expect(calls).toHaveLength(0);
  });

  it('reports a rejected code (GitHub answers 200 with an error) as 400', async () => {
    stubGitHub(
      happyRoutes({
        [TOKEN_URL]: () =>
          json({
            error: 'bad_verification_code',
            error_description: 'The code passed is incorrect or expired.',
          }),
      }),
    );
    const error = await client()
      .authenticate(INPUT)
      .catch((e) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.message).toBe('GitHub sign-in failed or expired. Try again.');
  });

  it('reports GitHub being down or unreachable as 502', async () => {
    stubGitHub(happyRoutes({ [TOKEN_URL]: () => json({}, 503) }));
    await expect(client().authenticate(INPUT)).rejects.toBeInstanceOf(
      BadGatewayException,
    );

    stubGitHub(
      happyRoutes({
        [TOKEN_URL]: () => {
          throw new TypeError('fetch failed');
        },
      }),
    );
    await expect(client().authenticate(INPUT)).rejects.toBeInstanceOf(
      BadGatewayException,
    );

    stubGitHub(
      happyRoutes({
        [USER_URL]: () => json({ message: 'Bad credentials' }, 401),
      }),
    );
    await expect(client().authenticate(INPUT)).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });
});
