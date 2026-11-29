import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import type { Env } from '../config/env.js';

/**
 * The MySQL connection. Kept in its own module so the e2e tests can swap it for an in-memory fake.
 * Entities register themselves through `TypeOrmModule.forFeature` (autoLoadEntities).
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        type: 'mysql',
        host: config.get('DB_HOST', { infer: true }),
        port: config.get('DB_PORT', { infer: true }),
        username: config.get('DB_USER', { infer: true }),
        password: config.get('DB_PASSWORD', { infer: true }),
        database: config.get('DB_NAME', { infer: true }),
        autoLoadEntities: true,
        synchronize: config.get('DB_SYNCHRONIZE', { infer: true }),
        charset: 'utf8mb4',
        // Store and read DATETIME values as UTC regardless of the server's local timezone.
        timezone: 'Z',
        // Return DATE columns as 'YYYY-MM-DD' strings: a JS Date would shift the day by timezone.
        dateStrings: ['DATE'],
        // Fail fast at boot instead of retrying for ~30 s (the @nestjs/typeorm default).
        retryAttempts: 3,
        retryDelay: 2000,
      }),
    }),
  ],
})
export class DatabaseModule {}
