import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';
import helmet from 'helmet';

import type { Env } from './config/env.js';

/** Matches the mobile client, which calls `${EXPO_PUBLIC_API_URL}/api/...`. */
export const API_PREFIX = 'api';

export function buildCorsOptions(allowedOrigins: string[]): CorsOptions {
  return {
    origin(origin, callback) {
      // No Origin header: native iOS/Android, curl, server-to-server. CORS is a browser rule only.
      if (!origin || allowedOrigins.includes(origin))
        return callback(null, true);
      // Not an error: the browser simply gets no CORS headers and blocks the response.
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    // The app sends a Bearer token, not cookies.
    credentials: false,
    maxAge: 600,
  };
}

/**
 * Express-level setup shared by main.ts and the e2e tests, so tests run the same stack.
 * Nest-level pieces (validation pipe, auth guard, filters, middleware) live in AppModule.
 */
export function configureApp(app: NestExpressApplication) {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  app.setGlobalPrefix(API_PREFIX);
  // Small JSON bodies only: nothing in this API needs more.
  app.useBodyParser('json', { limit: '100kb' });
  app.use(helmet());
  app.enableCors(buildCorsOptions(config.get('CORS_ORIGINS', { infer: true })));
  app.enableShutdownHooks();
}
