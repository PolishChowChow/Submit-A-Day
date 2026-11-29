/**
 * Development seed: puts test accounts with tasks and day history into the database.
 * Run from server/ with `npm run db:seed` (MySQL must be up: `npm run db:up`).
 *
 * - Safe to re-run: it deletes and recreates ONLY the accounts listed in ACCOUNTS (matched by
 *   email; their tasks and days go with them through ON DELETE CASCADE). Other users are untouched.
 * - Refuses to run when NODE_ENV=production.
 * - Dates are relative to today on this machine, so "today" is always open to submit.
 */
import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';

import { hashPassword } from '../auth/password.js';
import { validateEnv, type Env } from '../config/env.js';
import { DayTask } from '../days/day-task.entity.js';
import { Day } from '../days/day.entity.js';
import { Task } from '../tasks/task.entity.js';
import { OAuthAccount } from '../users/oauth-account.entity.js';
import { User } from '../users/user.entity.js';
import { DatabaseModule } from './database.module.js';

/** Every seed account signs in with this password. */
export const SEED_PASSWORD = 'password123';

type SeedDay = {
  daysAgo: number;
  /** Indexes into the account's `tasks` that were completed that day. */
  done: number[];
  note?: string;
};

type SeedAccount = {
  email: string;
  name: string;
  purpose: string;
  tasks: string[];
  days: SeedDay[];
};

const DEFAULT_TASKS = [
  'Drink 2L of water',
  'Workout 30 min',
  'Read 20 pages',
  'Meditate 10 min',
  'No phone after 22:00',
];

/**
 * A long, irregular history: a current 10-day streak (ending yesterday), a 22-day best streak
 * further back, gaps between them, and every completion level from 0 to 5 of 5.
 */
function longHistory(): SeedDay[] {
  const runs = [
    { from: 1, to: 10 }, // current streak
    { from: 12, to: 14 },
    { from: 17, to: 38 }, // longest streak
    { from: 41, to: 45 },
    { from: 50, to: 60 },
  ];
  const notes: Record<number, string> = {
    1: 'Back on track.',
    5: 'Rough night, skipped the workout.',
    20: 'Best week so far!',
    30: 'Travel day.',
  };
  const days: SeedDay[] = [];
  for (const { from, to } of runs) {
    for (let daysAgo = from; daysAgo <= to; daysAgo++) {
      // Deterministic spread: 0..5 tasks done, rotating which ones.
      const count = (daysAgo * 7) % 6;
      const done = Array.from({ length: count }, (_, i) => (daysAgo + i) % 5);
      days.push({ daysAgo, done, note: notes[daysAgo] });
    }
  }
  return days;
}

export const ACCOUNTS: SeedAccount[] = [
  {
    // Same data as the mobile app's mock mode (mobile/src/dev/mock-api.ts).
    email: 'demo@example.com',
    name: 'Demo User',
    purpose: '5 tasks, last 7 days submitted (7-day streak), today open',
    tasks: DEFAULT_TASKS,
    days: [
      { daysAgo: 1, done: [0, 1, 2, 3, 4], note: 'Perfect day!' },
      { daysAgo: 2, done: [0, 2, 3] },
      { daysAgo: 3, done: [0, 1], note: 'Busy at work.' },
      { daysAgo: 4, done: [0, 1, 2, 4] },
      { daysAgo: 5, done: [], note: 'Sick day.' },
      { daysAgo: 6, done: [1, 2, 3] },
      { daysAgo: 7, done: [0, 1, 2, 3] },
    ],
  },
  {
    email: 'streak@example.com',
    name: 'Streak Tester',
    purpose:
      '~2 months of history with gaps: 10-day current, 22-day best streak',
    tasks: DEFAULT_TASKS,
    days: longHistory(),
  },
  {
    email: 'new@example.com',
    name: 'New User',
    purpose: '3 tasks, no submissions yet (first-day flow, 0-day streak)',
    tasks: ['Drink 2L of water', 'Walk 10k steps', 'Journal'],
    days: [],
  },
];

/** `YYYY-MM-DD` N days before today, in this machine's local time (like the app's todayIsoDate). */
function isoDaysAgo(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
    // Registers the entities with autoLoadEntities, as the feature modules do in the app.
    TypeOrmModule.forFeature([User, OAuthAccount, Task, Day, DayTask]),
  ],
})
class SeedModule {}

async function seed() {
  const app = await NestFactory.createApplicationContext(SeedModule, {
    logger: ['error', 'warn'],
  });

  try {
    const env = app.get<ConfigService<Env, true>>(ConfigService);
    if (env.get('NODE_ENV', { infer: true }) === 'production') {
      throw new Error('Refusing to seed with NODE_ENV=production.');
    }

    const passwordHash = await hashPassword(SEED_PASSWORD);
    const dataSource = app.get(DataSource);

    await dataSource.transaction(async (manager) => {
      await manager.delete(User, { email: In(ACCOUNTS.map((a) => a.email)) });

      for (const account of ACCOUNTS) {
        const user = await manager.save(
          manager.create(User, {
            email: account.email,
            name: account.name,
            passwordHash,
          }),
        );

        // Created a week before the oldest day, a second apart, so the checklist order is fixed.
        const oldest = Math.max(7, ...account.days.map((d) => d.daysAgo));
        const tasksCreatedAt = new Date(`${isoDaysAgo(oldest + 7)}T08:00:00Z`);
        const tasks = await manager.save(
          account.tasks.map((title, i) =>
            manager.create(Task, {
              userId: user.id,
              title,
              position: i,
              createdAt: new Date(tasksCreatedAt.getTime() + i * 1000),
            }),
          ),
        );

        const days = account.days.map(({ daysAgo, done, note }) => {
          const date = isoDaysAgo(daysAgo);
          return manager.create(Day, {
            userId: user.id,
            date,
            note: note ?? null,
            createdAt: new Date(`${date}T21:00:00Z`),
            // Same snapshot DaysService.create writes: every task, completed or not.
            tasks: tasks.map((task, position) => ({
              taskId: task.id,
              title: task.title,
              completed: done.includes(position),
              position,
            })),
          });
        });
        await manager.save(days);
      }
    });

    // console, not Logger: the context above keeps Nest's own 'log' level quiet.
    console.log(
      `Seeded ${ACCOUNTS.length} accounts into "${env.get('DB_NAME', { infer: true })}". Password for all: ${SEED_PASSWORD}`,
    );
    for (const account of ACCOUNTS) {
      console.log(
        `  ${account.email.padEnd(20)} ${String(account.days.length).padStart(2)} days  ${account.purpose}`,
      );
    }
  } finally {
    await app.close();
  }
}

await seed().catch((error: unknown) => {
  new Logger('Seed').error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
