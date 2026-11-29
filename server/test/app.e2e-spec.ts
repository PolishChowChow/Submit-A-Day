import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { fakeDataSource, FakeDatabaseModule } from './fake-database.module.js';

// Env for these tests is set in vitest.config.e2e.ts (it must exist before AppModule is imported).

describe('Submit-A-Day API (e2e)', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideModule(DatabaseModule)
      .useModule(FakeDatabaseModule)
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

  async function register(email: string, name = 'Test User') {
    const res = await http
      .post('/api/auth/register')
      .send({ name, email, password: 'password123' })
      .expect(201);
    return res.body as {
      token: string;
      user: { id: string; email: string; name: string };
    };
  }

  describe('health', () => {
    it('is public and checks the database', async () => {
      await http.get('/api/health').expect(200, { status: 'ok' });
      fakeDataSource.healthy = false;
      await http.get('/api/health').expect(503);
      fakeDataSource.healthy = true;
    });

    it('serves only under /api', async () => {
      await http.get('/health').expect(404);
    });
  });

  describe('middleware and CORS', () => {
    it('adds a request id, and keeps a safe incoming one', async () => {
      const res = await http.get('/api/health');
      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      const echoed = await http
        .get('/api/health')
        .set('X-Request-Id', 'abc-123');
      expect(echoed.headers['x-request-id']).toBe('abc-123');
      const unsafe = await http
        .get('/api/health')
        .set('X-Request-Id', 'bad id\twith spaces');
      expect(unsafe.headers['x-request-id']).not.toBe('bad id\twith spaces');
    });

    it('sets security headers (helmet)', async () => {
      const res = await http.get('/api/health');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('answers a preflight from an allowed origin', async () => {
      const res = await http
        .options('/api/days')
        .set('Origin', 'http://localhost:8081')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'authorization,content-type')
        .expect(204);
      expect(res.headers['access-control-allow-origin']).toBe(
        'http://localhost:8081',
      );
      expect(res.headers['access-control-allow-headers']).toMatch(
        /authorization/i,
      );
    });

    it('gives a foreign origin no CORS headers', async () => {
      const res = await http
        .get('/api/health')
        .set('Origin', 'https://evil.example');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('rejects oversized bodies', async () => {
      await http
        .post('/api/auth/login')
        .send({ email: 'a@b.co', password: 'x'.repeat(200_000) })
        .expect(413);
    });
  });

  describe('auth', () => {
    it('registers and never returns the password hash', async () => {
      const { token, user } = await register('  Alice@Example.com ', 'Alice');
      expect(token).toEqual(expect.any(String));
      expect(user).toEqual({
        id: expect.any(String),
        email: 'alice@example.com',
        name: 'Alice',
        hasPassword: true,
        github: null,
      });
    });

    it('refuses a duplicate email, case-insensitively', async () => {
      const res = await http
        .post('/api/auth/register')
        .send({
          name: 'Alice',
          email: 'ALICE@example.com',
          password: 'password123',
        })
        .expect(409);
      expect(res.body.message).toBe(
        'An account with this email already exists.',
      );
    });

    it('validates input and rejects unknown fields', async () => {
      const bad = await http
        .post('/api/auth/register')
        .send({ name: 'A', email: 'nope', password: 'short' })
        .expect(400);
      expect(bad.body.message).toEqual(
        expect.arrayContaining([
          'Name is too short',
          'Enter a valid email',
          'Use at least 8 characters',
        ]),
      );
      await http
        .post('/api/auth/register')
        .send({
          name: 'Bob',
          email: 'bob@example.com',
          password: 'password123',
          isAdmin: true,
        })
        .expect(400);
    });

    it('logs in, with the same error for a wrong password and an unknown email', async () => {
      const ok = await http
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'password123' })
        .expect(200);
      expect(ok.body.user.email).toBe('alice@example.com');

      const wrongPassword = await http
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'wrong-password' })
        .expect(401);
      const unknownEmail = await http
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'password123' })
        .expect(401);
      expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
    });

    it('guards /auth/me', async () => {
      await http.get('/api/auth/me').expect(401);
      await http
        .get('/api/auth/me')
        .set('Authorization', 'Bearer not-a-jwt')
        .expect(401);
      const { token, user } = await register('me@example.com');
      await http
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200, user);
      // A token signed with another secret.
      const forged = token.slice(0, token.lastIndexOf('.') + 1) + 'AAAA';
      await http
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);
    });
  });

  describe('tasks and days', () => {
    let token: string;
    let taskIds: string[];
    const auth = () => ({ Authorization: `Bearer ${token}` });

    beforeAll(async () => {
      ({ token } = await register('days@example.com'));
      taskIds = [];
      for (const title of ['Drink water', 'Workout', '  Read  ']) {
        const res = await http
          .post('/api/tasks')
          .set(auth())
          .send({ title })
          .expect(201);
        taskIds.push(res.body.id);
      }
    });

    it('requires a token', async () => {
      await http.get('/api/tasks').expect(401);
      await http.get('/api/days').expect(401);
      await http
        .post('/api/days')
        .send({ date: '2026-11-25', completedTaskIds: [] })
        .expect(401);
    });

    it('lists tasks in creation order, trimmed', async () => {
      const res = await http.get('/api/tasks').set(auth()).expect(200);
      expect(res.body).toEqual([
        { id: taskIds[0], title: 'Drink water' },
        { id: taskIds[1], title: 'Workout' },
        { id: taskIds[2], title: 'Read' },
      ]);
    });

    it('submits a day with a snapshot of every task', async () => {
      const res = await http
        .post('/api/days')
        .set(auth())
        .send({
          date: '2026-11-25',
          completedTaskIds: [taskIds[0], taskIds[2]],
          note: ' Good ',
        })
        .expect(201);
      expect(res.body).toEqual({
        id: expect.any(String),
        date: '2026-11-25',
        note: 'Good',
        createdAt: expect.stringMatching(/Z$/),
        tasks: [
          { taskId: taskIds[0], title: 'Drink water', completed: true },
          { taskId: taskIds[1], title: 'Workout', completed: false },
          { taskId: taskIds[2], title: 'Read', completed: true },
        ],
      });
    });

    it('refuses a second submission for the same date', async () => {
      const res = await http
        .post('/api/days')
        .set(auth())
        .send({ date: '2026-11-25', completedTaskIds: [] })
        .expect(409);
      expect(res.body.message).toBe('You already submitted this day.');
    });

    it('leaves the original day untouched when a duplicate is refused', async () => {
      const before = await http.get('/api/days').set(auth()).expect(200);
      const original = before.body.find(
        (d: { date: string }) => d.date === '2026-11-25',
      );

      await http
        .post('/api/days')
        .set(auth())
        .send({
          date: '2026-11-25',
          completedTaskIds: [taskIds[1]],
          note: 'Overwrite?',
        })
        .expect(409);

      const after = await http.get('/api/days').set(auth()).expect(200);
      expect(after.body).toHaveLength(before.body.length);
      await http
        .get(`/api/days/${original.id}`)
        .set(auth())
        .expect(200, original);
    });

    it('lets a different user submit the same date', async () => {
      const other = await register('same-date@example.com');
      await http
        .post('/api/days')
        .set('Authorization', `Bearer ${other.token}`)
        .send({ date: '2026-11-25', completedTaskIds: [] })
        .expect(201);
    });

    it('accepts only one of two simultaneous submissions for the same date', async () => {
      // Double tap, or two devices: both requests can pass the "already exists?" check.
      const racer = await register('racer@example.com');
      const submit = () =>
        http
          .post('/api/days')
          .set('Authorization', `Bearer ${racer.token}`)
          .send({ date: '2026-11-23', completedTaskIds: [] });

      const results = await Promise.all([submit(), submit(), submit()]);

      expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
        201, 409, 409,
      ]);
      for (const refused of results.filter((r) => r.status === 409)) {
        expect(refused.body.message).toBe('You already submitted this day.');
      }
      const list = await http
        .get('/api/days')
        .set('Authorization', `Bearer ${racer.token}`)
        .expect(200);
      expect(list.body).toHaveLength(1);
    });

    it('validates the date and task ids', async () => {
      for (const date of [
        '2026-02-30',
        '25-11-2026',
        '2026-11-25T00:00:00Z',
        'today',
      ]) {
        await http
          .post('/api/days')
          .set(auth())
          .send({ date, completedTaskIds: [] })
          .expect(400);
      }
      await http
        .post('/api/days')
        .set(auth())
        .send({ date: '2026-11-20', completedTaskIds: ['t1'] })
        .expect(400);
    });

    it("refuses another user's task ids", async () => {
      const other = await register('other@example.com');
      const theirs = await http
        .post('/api/tasks')
        .set('Authorization', `Bearer ${other.token}`)
        .send({ title: 'Secret' })
        .expect(201);
      await http
        .post('/api/days')
        .set(auth())
        .send({ date: '2026-11-21', completedTaskIds: [theirs.body.id] })
        .expect(400);
    });

    it('lists newest first and fetches one, scoped to the owner', async () => {
      await http
        .post('/api/days')
        .set(auth())
        .send({ date: '2026-11-26', completedTaskIds: [] })
        .expect(201);
      await http
        .post('/api/days')
        .set(auth())
        .send({ date: '2026-11-24', completedTaskIds: [] })
        .expect(201);

      const list = await http.get('/api/days').set(auth()).expect(200);
      expect(list.body.map((d: { date: string }) => d.date)).toEqual([
        '2026-11-26',
        '2026-11-25',
        '2026-11-24',
      ]);
      expect(list.body[0]).not.toHaveProperty('note');

      const id = list.body[1].id;
      const one = await http.get(`/api/days/${id}`).set(auth()).expect(200);
      expect(one.body.date).toBe('2026-11-25');

      const stranger = await register('stranger@example.com');
      await http
        .get(`/api/days/${id}`)
        .set('Authorization', `Bearer ${stranger.token}`)
        .expect(404);
      const strangerList = await http
        .get('/api/days')
        .set('Authorization', `Bearer ${stranger.token}`)
        .expect(200);
      expect(strangerList.body).toEqual([]);

      await http.get('/api/days/not-a-uuid').set(auth()).expect(400);
    });
  });

  describe('managing tasks (habits)', () => {
    let token: string;
    const auth = () => ({ Authorization: `Bearer ${token}` });
    const createTask = async (title: string) =>
      (await http.post('/api/tasks').set(auth()).send({ title }).expect(201))
        .body as { id: string; title: string };

    beforeAll(async () => {
      ({ token } = await register('habits@example.com'));
    });

    it('rejects a blank title', async () => {
      const res = await http
        .post('/api/tasks')
        .set(auth())
        .send({ title: '   ' })
        .expect(400);
      expect(res.body.message).toEqual(['Title is required']);
    });

    it('deletes a task: gone from the list, past days keep their snapshot', async () => {
      const water = await createTask('Drink water');
      const walk = await createTask('Walk');
      await http
        .post('/api/days')
        .set(auth())
        .send({ date: '2026-11-10', completedTaskIds: [water.id] })
        .expect(201);

      await http.delete(`/api/tasks/${water.id}`).set(auth()).expect(204);

      const tasks = await http.get('/api/tasks').set(auth()).expect(200);
      expect(tasks.body).toEqual([walk]);
      const days = await http.get('/api/days').set(auth()).expect(200);
      expect(days.body[0].tasks).toEqual([
        { taskId: water.id, title: 'Drink water', completed: true },
        { taskId: walk.id, title: 'Walk', completed: false },
      ]);
      // A later day is built from the current tasks only.
      const next = await http
        .post('/api/days')
        .set(auth())
        .send({ date: '2026-11-11', completedTaskIds: [] })
        .expect(201);
      expect(next.body.tasks).toEqual([
        { taskId: walk.id, title: 'Walk', completed: false },
      ]);
    });

    it("404s for a missing or someone else's task, 400 for a bad id, 401 without a token", async () => {
      const mine = await createTask('Mine');
      const stranger = await register('habit-stranger@example.com');
      await http
        .delete(`/api/tasks/${mine.id}`)
        .set('Authorization', `Bearer ${stranger.token}`)
        .expect(404);
      await http.delete(`/api/tasks/${mine.id}`).set(auth()).expect(204);
      await http.delete(`/api/tasks/${mine.id}`).set(auth()).expect(404);
      await http.delete('/api/tasks/not-a-uuid').set(auth()).expect(400);
      await http.delete(`/api/tasks/${mine.id}`).expect(401);
    });
  });

  describe('reordering tasks', () => {
    let token: string;
    const auth = () => ({ Authorization: `Bearer ${token}` });
    const titles = async () =>
      (await http.get('/api/tasks').set(auth()).expect(200)).body.map(
        (task: { title: string }) => task.title,
      );
    let ids: Record<string, string>;

    beforeAll(async () => {
      ({ token } = await register('order@example.com'));
      ids = {};
      for (const title of ['A', 'B', 'C']) {
        const res = await http
          .post('/api/tasks')
          .set(auth())
          .send({ title })
          .expect(201);
        ids[title] = res.body.id;
      }
    });

    it('saves a new order: returned, listed, and used for the next day', async () => {
      const res = await http
        .put('/api/tasks/order')
        .set(auth())
        .send({ ids: [ids.C, ids.A, ids.B] })
        .expect(200);
      expect(res.body.map((t: { title: string }) => t.title)).toEqual([
        'C',
        'A',
        'B',
      ]);
      expect(await titles()).toEqual(['C', 'A', 'B']);

      const day = await http
        .post('/api/days')
        .set(auth())
        .send({ date: '2026-10-01', completedTaskIds: [] })
        .expect(201);
      expect(day.body.tasks.map((t: { title: string }) => t.title)).toEqual([
        'C',
        'A',
        'B',
      ]);
    });

    it('adds new tasks at the end of the custom order', async () => {
      const res = await http
        .post('/api/tasks')
        .set(auth())
        .send({ title: 'D' })
        .expect(201);
      ids.D = res.body.id;
      expect(await titles()).toEqual(['C', 'A', 'B', 'D']);
    });

    it('refuses an order that is not exactly your tasks, each once', async () => {
      const other = await register('order-other@example.com');
      const theirs = await http
        .post('/api/tasks')
        .set('Authorization', `Bearer ${other.token}`)
        .send({ title: 'Theirs' })
        .expect(201);

      const bad = [
        [ids.A, ids.B, ids.C], // missing D
        [ids.A, ids.B, ids.C, ids.D, ids.A], // duplicate
        [ids.A, ids.B, ids.C, theirs.body.id], // someone else's
        [ids.A, ids.B, ids.C, 'not-a-uuid'],
      ];
      for (const order of bad) {
        await http
          .put('/api/tasks/order')
          .set(auth())
          .send({ ids: order })
          .expect(400);
      }
      await http.put('/api/tasks/order').set(auth()).send({}).expect(400);
      expect(await titles()).toEqual(['C', 'A', 'B', 'D']);
    });

    it('requires a token', async () => {
      await http
        .put('/api/tasks/order')
        .send({ ids: [ids.A] })
        .expect(401);
    });
  });
});
