import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module.js';
import { API_PREFIX, configureApp } from './app.setup.js';
import type { Env } from './config/env.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  // On SIGTERM (docker stop, a redeploy) close the DB pool cleanly instead of being killed.
  app.enableShutdownHooks();

  const port = app
    .get<ConfigService<Env, true>>(ConfigService)
    .get('PORT', { infer: true });
  // 0.0.0.0 so a phone or emulator on the same network can reach the dev machine.
  await app.listen(port, '0.0.0.0');
  Logger.log(
    `Listening on http://localhost:${port}/${API_PREFIX}`,
    'Bootstrap',
  );
}
await bootstrap();
