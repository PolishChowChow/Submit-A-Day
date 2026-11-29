/**
 * For the TypeORM CLI only (`npm run db:migration:*`); the app connects through DatabaseModule.
 * Reads the DB_* settings from the environment, plus server/.env when there is one (variables
 * already set win, so CI or a deploy host can pass them directly).
 */
import { DataSource } from 'typeorm';

import { readDatabaseEnv } from '../config/env.js';
import { ENTITIES, mysqlOptions } from './database-options.js';

try {
  process.loadEnvFile();
} catch {
  // No .env in the working directory: use the environment as it is.
}

const env = readDatabaseEnv(process.env, process.env.NODE_ENV ?? 'development');

export default new DataSource({
  ...mysqlOptions(env),
  entities: ENTITIES,
  // The CLI compares entities with the real schema; it must never change it on its own.
  synchronize: false,
  migrationsRun: false,
});
