import type { DataSourceOptions } from 'typeorm';

import type { DatabaseEnv } from '../config/env.js';
import { DayTask } from '../days/day-task.entity.js';
import { Day } from '../days/day.entity.js';
import { Task } from '../tasks/task.entity.js';
import { OAuthAccount } from '../users/oauth-account.entity.js';
import { User } from '../users/user.entity.js';
import { MIGRATIONS } from './migrations/index.js';

/** Every entity. The app registers them through forFeature; the migration CLI needs the list. */
export const ENTITIES = [User, OAuthAccount, Task, Day, DayTask];

/**
 * MySQL connection settings shared by the app (DatabaseModule) and the migration CLI
 * (data-source.ts), so both see the same schema rules.
 *
 * Schema: development may use DB_SYNCHRONIZE=true (tables follow the entities). Otherwise,
 * always in production, pending migrations run on boot, before the API serves a request.
 */
export function mysqlOptions(db: DatabaseEnv) {
  return {
    type: 'mysql',
    host: db.DB_HOST,
    port: db.DB_PORT,
    username: db.DB_USER,
    password: db.DB_PASSWORD,
    database: db.DB_NAME,
    synchronize: db.DB_SYNCHRONIZE,
    migrations: MIGRATIONS,
    migrationsRun: !db.DB_SYNCHRONIZE,
    // Each migration in its own transaction: a failed one leaves the earlier ones applied.
    migrationsTransactionMode: 'each',
    charset: 'utf8mb4',
    // Store and read DATETIME values as UTC regardless of the server's local timezone.
    timezone: 'Z',
    // Return DATE columns as 'YYYY-MM-DD' strings: a JS Date would shift the day by timezone.
    dateStrings: ['DATE'],
  } satisfies DataSourceOptions;
}
