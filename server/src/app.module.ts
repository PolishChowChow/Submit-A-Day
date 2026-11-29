import {
  MiddlewareConsumer,
  Module,
  NestModule,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';

import { AuthModule } from './auth/auth.module.js';
import { QueryFailedFilter } from './common/filters/query-failed.filter.js';
import { RequestLoggerMiddleware } from './common/middleware/request-logger.middleware.js';
import { validateEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { DaysModule } from './days/days.module.js';
import { HealthController } from './health/health.controller.js';
import { TasksModule } from './tasks/tasks.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    DatabaseModule,
    AuthModule,
    TasksModule,
    DaysModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true, // drop properties the DTO doesn't declare...
        forbidNonWhitelisted: true, // ...and reject the request if any were sent
        transform: true, // run @Transform (trim, lower-case) and give handlers DTO instances
      }),
    },
    { provide: APP_FILTER, useClass: QueryFailedFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('{*splat}');
  }
}
