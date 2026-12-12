import { registerServiceWorker } from '../register-service-worker';

function navigatorWithServiceWorker() {
  const register = jest.fn(async () => ({}));
  return { navigator: { serviceWorker: { register } }, register };
}

const production = { platform: 'web' as const, isDev: false, secure: true };

describe('registerServiceWorker', () => {
  it('registers /sw.js for the whole site in a production web build on a secure page', () => {
    const { navigator, register } = navigatorWithServiceWorker();
    expect(registerServiceWorker({ ...production, navigator })).toBe('registered');
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
  });

  it.each([
    ['in development (it would keep serving stale bundles)', { isDev: true }],
    ['on iOS / Android (native apps)', { platform: 'android' as const }],
    ['on an insecure page (browsers refuse service workers on plain http)', { secure: false }],
  ])('does nothing %s', (_case, override) => {
    const { navigator, register } = navigatorWithServiceWorker();
    expect(registerServiceWorker({ ...production, navigator, ...override })).toBe('skipped');
    expect(register).not.toHaveBeenCalled();
  });

  it('does nothing in browsers without service workers', () => {
    expect(registerServiceWorker({ ...production, navigator: {} })).toBe('skipped');
  });

  it('a failed registration is harmless (the app works without it)', async () => {
    const register = jest.fn(async () => {
      throw new Error('blocked');
    });
    expect(
      registerServiceWorker({ ...production, navigator: { serviceWorker: { register } } })
    ).toBe('registered');
    await Promise.resolve();
  });
});
