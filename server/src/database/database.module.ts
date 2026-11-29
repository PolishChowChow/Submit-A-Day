import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import type { Env } from '../config/env.js';
import { mysqlOptions } from './database-options.js';

/**
 * The MySQL connection. Kept in its own module so the e2e tests can swap it for an in-memory fake.
 * Entities register themselves through `TypeOrmModule.forFeature` (autoLoadEntities).
 * Schema: synchronize in development, migrations otherwise (see database-options.ts).
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        ...mysqlOptions({
          DB_HOST: config.get('DB_HOST', { infer: true }),
          DB_PORT: config.get('DB_PORT', { infer: true }),
          DB_USER: config.get('DB_USER', { infer: true }),
          DB_PASSWORD: config.get('DB_PASSWORD', { infer: true }),
          DB_NAME: config.get('DB_NAME', { infer: true }),
          DB_SYNCHRONIZE: config.get('DB_SYNCHRONIZE', { infer: true }),
        }),
        autoLoadEntities: true,
        // Fail fast at boot instead of retrying for ~30 s (the @nestjs/typeorm default).
        retryAttempts: 3,
        retryDelay: 2000,
      }),
    }),
  ],
})
export class DatabaseModule {}
