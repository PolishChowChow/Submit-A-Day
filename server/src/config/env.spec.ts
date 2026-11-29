import { parseOrigins, validateEnv } from './env.js';

const base = {
  DB_USER: 'app',
  DB_NAME: 'app',
  JWT_SECRET: 'x'.repeat(32),
  GITHUB_CLIENT_ID: 'Iv1.abc',
  GITHUB_CLIENT_SECRET: 'github-secret',
  GITHUB_REDIRECT_URIS: 'mobile://oauth/github',
};

describe('validateEnv', () => {
  it('applies defaults', () => {
    expect(validateEnv(base)).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      DB_HOST: '127.0.0.1',
      DB_PORT: 3306,
      DB_PASSWORD: '',
      DB_SYNCHRONIZE: false,
      JWT_EXPIRES_IN: 604800,
      CORS_ORIGINS: [],
    });
  });

  it('requires a long enough JWT secret', () => {
    expect(() => validateEnv({ ...base, JWT_SECRET: undefined })).toThrow(
      'JWT_SECRET is required',
    );
    expect(() => validateEnv({ ...base, JWT_SECRET: 'short' })).toThrow(
      'at least 32',
    );
  });

  it('rejects malformed numbers and booleans', () => {
    expect(() => validateEnv({ ...base, PORT: 'abc' })).toThrow('PORT');
    expect(() => validateEnv({ ...base, DB_SYNCHRONIZE: 'yes' })).toThrow(
      'DB_SYNCHRONIZE',
    );
  });

  describe('GitHub sign-in (required)', () => {
    it('parses id, secret and redirect URIs (kept exact, only trimmed)', () => {
      expect(
        validateEnv({
          ...base,
          GITHUB_REDIRECT_URIS:
            ' mobile://oauth/github , http://localhost:8081/oauth/github ,',
        }).GITHUB,
      ).toEqual({
        clientId: 'Iv1.abc',
        clientSecret: 'github-secret',
        redirectUris: [
          'mobile://oauth/github',
          'http://localhost:8081/oauth/github',
        ],
      });
    });

    it.each([
      'GITHUB_CLIENT_ID',
      'GITHUB_CLIENT_SECRET',
      'GITHUB_REDIRECT_URIS',
    ])('refuses to start without %s, pointing to the setup guide', (key) => {
      for (const value of [undefined, '', '   ']) {
        expect(() => validateEnv({ ...base, [key]: value })).toThrow(
          new RegExp(`${key} is required.*GitHub sign-in → Setup`),
        );
      }
    });

    it('refuses redirect URIs that are not absolute URLs', () => {
      expect(() =>
        validateEnv({ ...base, GITHUB_REDIRECT_URIS: 'oauth/github' }),
      ).toThrow('GITHUB_REDIRECT_URIS: "oauth/github" is not an absolute URL');
    });
  });

  it('refuses schema sync in production', () => {
    expect(() =>
      validateEnv({ ...base, NODE_ENV: 'production', DB_SYNCHRONIZE: 'true' }),
    ).toThrow('must not be enabled in production');
  });
});

describe('parseOrigins', () => {
  it('splits, trims and drops trailing slashes', () => {
    expect(
      parseOrigins(' http://localhost:8081/ , https://app.example.com,,'),
    ).toEqual(['http://localhost:8081', 'https://app.example.com']);
  });
});
