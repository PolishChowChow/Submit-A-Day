import { BadRequestException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import {
  GitHubClient,
  type GitHubProfile,
} from '../src/auth/github/github.client.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { FakeDatabaseModule } from './fake-database.module.js';

/**
 * Stands in for GitHub: each authorization code maps to a GitHub profile. The real client's HTTP
 * calls, PKCE and redirect-URI checks are covered by src/auth/github/github.client.spec.ts.
 */
class FakeGitHub {
  private readonly codes = new Map<string, GitHubProfile>();
  private next = 0;

  /** Simulates "the user approved on GitHub": returns the code GitHub would redirect back with. */
  approve(profile: GitHubProfile) {
    const code = `code-${++this.next}`;
    this.codes.set(code, profile);
    return code;
  }

  async authenticate({ code }: { code: string }): Promise<GitHubProfile> {
    const profile = this.codes.get(code);
    // Codes are single use, like GitHub's.
    this.codes.delete(code);
    if (!profile)
      throw new BadRequestException(
        'GitHub sign-in failed or expired. Try again.',
      );
    return profile;
  }
}

const REDIRECT_URI = 'mobile://oauth/github';
const VERIFIER = 'v'.repeat(43);

let githubIds = 1000;
function githubUser(overrides: Partial<GitHubProfile> = {}): GitHubProfile {
  const id = String(++githubIds);
  return {
    id,
    login: `octo${id}`,
    name: `Octo ${id}`,
    email: `octo${id}@users.example.com`,
    ...overrides,
  };
}

describe('GitHub sign-in and account linking (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  const github = new FakeGitHub();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideModule(DatabaseModule)
      .useModule(FakeDatabaseModule)
      .overrideProvider(GitHubClient)
      .useValue(github)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app.close();
  });

  const body = (code: string) => ({
    code,
    redirectUri: REDIRECT_URI,
    codeVerifier: VERIFIER,
  });
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  function signInWithGitHub(profile: GitHubProfile) {
    return http.post('/api/auth/github').send(body(github.approve(profile)));
  }

  async function registerWithPassword(email: string) {
    const res = await http
      .post('/api/auth/register')
      .send({ name: 'Pass Word', email, password: 'password123' })
      .expect(201);
    return res.body as { token: string; user: { id: string } };
  }

  describe('POST /api/auth/github (sign in or sign up)', () => {
    it('creates an account on first sign-in, with GitHub connected and no password', async () => {
      const profile = githubUser({ email: 'New.Octo@Example.com' });
      const res = await signInWithGitHub(profile).expect(200);

      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toEqual({
        id: expect.any(String),
        email: 'new.octo@example.com',
        name: profile.name,
        hasPassword: false,
        github: { login: profile.login },
      });
      await http
        .get('/api/auth/me')
        .set(bearer(res.body.token))
        .expect(200, res.body.user);
    });

    it('signs the same GitHub account into the same user next time', async () => {
      const profile = githubUser();
      const first = await signInWithGitHub(profile).expect(200);
      const second = await signInWithGitHub(profile).expect(200);
      expect(second.body.user.id).toBe(first.body.user.id);
    });

    it('matches on the GitHub id, not the email or login, and keeps the login up to date', async () => {
      const profile = githubUser();
      const first = await signInWithGitHub(profile).expect(200);
      const renamed = {
        ...profile,
        login: 'renamed-octo',
        email: 'changed@example.com',
      };
      const second = await signInWithGitHub(renamed).expect(200);
      expect(second.body.user.id).toBe(first.body.user.id);
      expect(second.body.user.github).toEqual({ login: 'renamed-octo' });
      // The account email is ours: a changed GitHub email doesn't rewrite it.
      expect(second.body.user.email).toBe(profile.email);
    });

    it('falls back to the login when the GitHub profile has no name', async () => {
      const profile = githubUser({ name: null });
      const res = await signInWithGitHub(profile).expect(200);
      expect(res.body.user.name).toBe(profile.login);
    });

    it('does NOT attach to an existing password account with the same email', async () => {
      // Password sign-up doesn't verify emails, so linking by email would let whoever registered
      // the address first take over the GitHub user's account.
      await registerWithPassword('taken@example.com');
      const res = await signInWithGitHub(
        githubUser({ email: 'TAKEN@example.com' }),
      ).expect(409);
      expect(res.body.message).toBe(
        'An account with this email already exists. Sign in with your password, then connect GitHub in Settings.',
      );
    });

    it('refuses a GitHub account without a verified email', async () => {
      const res = await signInWithGitHub(githubUser({ email: null })).expect(
        400,
      );
      expect(res.body.message).toBe(
        'Your GitHub account has no verified email address. Add one on GitHub and try again.',
      );
    });

    it('answers a bad or reused code with 400, never 401', async () => {
      const code = github.approve(githubUser());
      await http.post('/api/auth/github').send(body(code)).expect(200);
      const reused = await http
        .post('/api/auth/github')
        .send(body(code))
        .expect(400);
      expect(reused.body.message).toBe(
        'GitHub sign-in failed or expired. Try again.',
      );
    });

    it('validates the body', async () => {
      await http.post('/api/auth/github').send({}).expect(400);
      await http
        .post('/api/auth/github')
        .send({ ...body('x'), codeVerifier: 'too-short' })
        .expect(400);
      await http
        .post('/api/auth/github')
        .send({ ...body('x'), extra: true })
        .expect(400);
    });

    it('a GitHub-only account cannot sign in with a password, and its email cannot be re-registered', async () => {
      const profile = githubUser();
      await signInWithGitHub(profile).expect(200);
      const login = await http
        .post('/api/auth/login')
        .send({ email: profile.email, password: 'password123' })
        .expect(401);
      expect(login.body.message).toBe('Invalid email or password.');
      await http
        .post('/api/auth/register')
        .send({
          name: 'Someone',
          email: profile.email,
          password: 'password123',
        })
        .expect(409);
    });
  });

  describe('POST /api/auth/github/link (connect to the signed-in account)', () => {
    it('requires a session', async () => {
      await http
        .post('/api/auth/github/link')
        .send(body(github.approve(githubUser())))
        .expect(401);
    });

    it('connects GitHub to a password account; GitHub sign-in then opens that account', async () => {
      const { token, user } = await registerWithPassword('linker@example.com');
      const profile = githubUser({ email: 'linker@example.com' });

      const linked = await http
        .post('/api/auth/github/link')
        .set(bearer(token))
        .send(body(github.approve(profile)))
        .expect(200);
      expect(linked.body).toMatchObject({
        id: user.id,
        hasPassword: true,
        github: { login: profile.login },
      });

      const viaGitHub = await signInWithGitHub(profile).expect(200);
      expect(viaGitHub.body.user.id).toBe(user.id);
      // The password still works too.
      await http
        .post('/api/auth/login')
        .send({ email: 'linker@example.com', password: 'password123' })
        .expect(200);
    });

    it('links a GitHub account whose email differs from the account email', async () => {
      const { token } = await registerWithPassword('work@example.com');
      const res = await http
        .post('/api/auth/github/link')
        .set(bearer(token))
        .send(body(github.approve(githubUser({ email: 'home@example.com' }))))
        .expect(200);
      expect(res.body.email).toBe('work@example.com');
    });

    it('refuses a GitHub account that belongs to another user', async () => {
      const profile = githubUser();
      await signInWithGitHub(profile).expect(200);
      const { token } = await registerWithPassword('second@example.com');
      const res = await http
        .post('/api/auth/github/link')
        .set(bearer(token))
        .send(body(github.approve(profile)))
        .expect(409);
      expect(res.body.message).toBe(
        'This GitHub account is already connected to another user.',
      );
    });

    it('refuses a second, different GitHub account', async () => {
      const { token } = await registerWithPassword('twice@example.com');
      await http
        .post('/api/auth/github/link')
        .set(bearer(token))
        .send(body(github.approve(githubUser())))
        .expect(200);
      const res = await http
        .post('/api/auth/github/link')
        .set(bearer(token))
        .send(body(github.approve(githubUser())))
        .expect(409);
      expect(res.body.message).toBe(
        'Your account is already connected to GitHub. Disconnect it first.',
      );
    });

    it('linking the same GitHub account again is a no-op', async () => {
      const { token } = await registerWithPassword('again@example.com');
      const profile = githubUser();
      await http
        .post('/api/auth/github/link')
        .set(bearer(token))
        .send(body(github.approve(profile)))
        .expect(200);
      const again = await http
        .post('/api/auth/github/link')
        .set(bearer(token))
        .send(body(github.approve(profile)))
        .expect(200);
      expect(again.body.github).toEqual({ login: profile.login });
    });

    it('a GitHub failure while signed in is a 400, so the app does not sign the user out', async () => {
      const { token } = await registerWithPassword('failing@example.com');
      await http
        .post('/api/auth/github/link')
        .set(bearer(token))
        .send(body('never-approved'))
        .expect(400);
    });
  });

  describe('DELETE /api/auth/github (disconnect)', () => {
    it('disconnects GitHub from an account that has a password', async () => {
      const { token } = await registerWithPassword('unlink@example.com');
      const profile = githubUser();
      await http
        .post('/api/auth/github/link')
        .set(bearer(token))
        .send(body(github.approve(profile)))
        .expect(200);

      const res = await http
        .delete('/api/auth/github')
        .set(bearer(token))
        .expect(200);
      expect(res.body).toMatchObject({ hasPassword: true, github: null });

      // That GitHub account no longer opens this user: it would create a new account instead.
      const viaGitHub = await signInWithGitHub(profile).expect(200);
      expect(viaGitHub.body.user.email).toBe(profile.email);
    });

    it('refuses to disconnect the only way a GitHub-only user can sign in', async () => {
      const { body: auth } = await signInWithGitHub(githubUser()).expect(200);
      const res = await http
        .delete('/api/auth/github')
        .set(bearer(auth.token))
        .expect(400);
      expect(res.body.message).toBe(
        "GitHub is the only way to sign in to this account, so it can't be disconnected.",
      );
      const me = await http
        .get('/api/auth/me')
        .set(bearer(auth.token))
        .expect(200);
      expect(me.body.github).not.toBeNull();
    });

    it('is a no-op when GitHub is not connected', async () => {
      const { token } = await registerWithPassword('never-linked@example.com');
      const res = await http
        .delete('/api/auth/github')
        .set(bearer(token))
        .expect(200);
      expect(res.body.github).toBeNull();
    });

    it('requires a session', async () => {
      await http.delete('/api/auth/github').expect(401);
    });
  });
});
