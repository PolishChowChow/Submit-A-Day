/**
 * Environment variables, parsed and validated once at startup.
 * The app refuses to boot with a missing or malformed value instead of failing later at runtime.
 */
export type Env = {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;

  DB_HOST: string;
  DB_PORT: number;
  DB_USER: string;
  DB_PASSWORD: string;
  DB_NAME: string;
  /** Let TypeORM create/alter tables from the entities. Development only: it can drop data. */
  DB_SYNCHRONIZE: boolean;

  JWT_SECRET: string;
  /** Token lifetime in seconds. */
  JWT_EXPIRES_IN: number;

  /** Browser origins allowed by CORS. Native iOS/Android requests carry no Origin and are not affected. */
  CORS_ORIGINS: string[];

  /** GitHub OAuth (see auth/github). Required: the server refuses to start without it. */
  GITHUB: {
    clientId: string;
    /** Server-only: the token exchange needs it, so the app never sees it. */
    clientSecret: string;
    /** Redirect URLs the app may use (must also be registered on GitHub). */
    redirectUris: string[];
  };
};

const MIN_JWT_SECRET_LENGTH = 32;

function readString(
  raw: Record<string, unknown>,
  key: string,
  fallback?: string,
): string {
  const value = raw[key];
  if (typeof value === 'string' && value.trim() !== '') return value.trim();
  if (fallback !== undefined) return fallback;
  throw new Error(`${key} is required`);
}

function readInt(
  raw: Record<string, unknown>,
  key: string,
  fallback: number,
): number {
  const value = raw[key];
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0)
    throw new Error(`${key} must be a positive integer`);
  return parsed;
}

function readBool(
  raw: Record<string, unknown>,
  key: string,
  fallback: boolean,
): boolean {
  const value = raw[key];
  if (value === undefined || value === '') return fallback;
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  throw new Error(`${key} must be "true" or "false"`);
}

export function parseOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export type DatabaseEnv = Pick<
  Env,
  | 'DB_HOST'
  | 'DB_PORT'
  | 'DB_USER'
  | 'DB_PASSWORD'
  | 'DB_NAME'
  | 'DB_SYNCHRONIZE'
>;

/**
 * The DB_* settings alone. Shared by validateEnv (the app) and src/database/data-source.ts (the
 * TypeORM migration CLI, which shouldn't need JWT or GitHub settings just to reach the database).
 */
export function readDatabaseEnv(
  raw: Record<string, unknown>,
  nodeEnv: string,
): DatabaseEnv {
  const synchronize = readBool(raw, 'DB_SYNCHRONIZE', false);
  if (synchronize && nodeEnv === 'production') {
    // Production schema changes go through migrations (src/database/migrations), never sync.
    throw new Error('DB_SYNCHRONIZE must not be enabled in production');
  }
  return {
    DB_HOST: readString(raw, 'DB_HOST', '127.0.0.1'),
    DB_PORT: readInt(raw, 'DB_PORT', 3306),
    DB_USER: readString(raw, 'DB_USER'),
    // An empty password is allowed for a local throwaway database.
    DB_PASSWORD: typeof raw.DB_PASSWORD === 'string' ? raw.DB_PASSWORD : '',
    DB_NAME: readString(raw, 'DB_NAME'),
    DB_SYNCHRONIZE: synchronize,
  };
}

/** Passed to ConfigModule as `validate`: throws on bad config, returns the typed values. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const nodeEnv = readString(raw, 'NODE_ENV', 'development');
  if (
    nodeEnv !== 'development' &&
    nodeEnv !== 'production' &&
    nodeEnv !== 'test'
  ) {
    throw new Error('NODE_ENV must be development, production or test');
  }

  const jwtSecret = readString(raw, 'JWT_SECRET');
  if (jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters`,
    );
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: readInt(raw, 'PORT', 3000),
    ...readDatabaseEnv(raw, nodeEnv),
    JWT_SECRET: jwtSecret,
    JWT_EXPIRES_IN: readInt(raw, 'JWT_EXPIRES_IN', 60 * 60 * 24 * 7),
    CORS_ORIGINS: parseOrigins(readString(raw, 'CORS_ORIGINS', '')),
    GITHUB: readGitHub(raw),
  };
}

const GITHUB_SETUP_HINT =
  'register a GitHub App and copy its values into server/.env (see server/PROJECT_STRUCTURE.md → GitHub sign-in → Setup)';

/** Required: the server doesn't start without a complete GitHub sign-in configuration. */
function requireGitHubValue(raw: Record<string, unknown>, key: string) {
  const value = readString(raw, key, '');
  if (!value) throw new Error(`${key} is required: ${GITHUB_SETUP_HINT}`);
  return value;
}

function readGitHub(raw: Record<string, unknown>): Env['GITHUB'] {
  const clientId = requireGitHubValue(raw, 'GITHUB_CLIENT_ID');
  const clientSecret = requireGitHubValue(raw, 'GITHUB_CLIENT_SECRET');
  // Exact values, not normalized: GitHub compares redirect URIs character for character.
  const redirectUris = requireGitHubValue(raw, 'GITHUB_REDIRECT_URIS')
    .split(',')
    .map((uri) => uri.trim())
    .filter(Boolean);
  if (redirectUris.length === 0) {
    throw new Error(`GITHUB_REDIRECT_URIS is required: ${GITHUB_SETUP_HINT}`);
  }
  for (const uri of redirectUris) {
    // Custom schemes (mobile://…) are URLs too; a bare path is a typo.
    if (!URL.canParse(uri)) {
      throw new Error(
        `GITHUB_REDIRECT_URIS: "${uri}" is not an absolute URL (e.g. mobile://oauth/github)`,
      );
    }
  }
  return { clientId, clientSecret, redirectUris };
}
