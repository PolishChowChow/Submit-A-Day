import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Read by ConfigModule when AppModule is imported. The database is faked (test/fake-database.module.ts).
    env: {
      NODE_ENV: 'test',
      DB_USER: 'test',
      DB_NAME: 'test',
      JWT_SECRET: 'e2e-test-secret-that-is-at-least-32-chars',
      CORS_ORIGINS: 'http://localhost:8081',
      // GitHub itself is faked in test/github-auth.e2e-spec.ts; this only turns the feature on.
      GITHUB_CLIENT_ID: 'e2e-client-id',
      GITHUB_CLIENT_SECRET: 'e2e-client-secret',
      GITHUB_REDIRECT_URIS: 'mobile://oauth/github',
    },
  },
});
