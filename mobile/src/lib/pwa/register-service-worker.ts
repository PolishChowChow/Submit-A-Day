import { Platform } from 'react-native';

type ServiceWorkerNavigator = {
  serviceWorker?: { register: (url: string, options?: { scope?: string }) => Promise<unknown> };
};

type Options = {
  platform?: typeof Platform.OS;
  isDev?: boolean;
  /** window.isSecureContext: https, or localhost. Browsers refuse service workers elsewhere. */
  secure?: boolean;
  navigator?: ServiceWorkerNavigator;
};

/**
 * Registers public/sw.js (the PWA's offline shell) in production web builds. Skipped in
 * development (it would keep serving old bundles while you edit), on iOS/Android, on insecure
 * pages and in browsers without service workers. A failed registration is ignored: the app works
 * the same without it.
 */
export function registerServiceWorker({
  platform = Platform.OS,
  isDev = __DEV__,
  secure = globalThis.isSecureContext === true,
  navigator = globalThis.navigator as ServiceWorkerNavigator | undefined,
}: Options = {}): 'registered' | 'skipped' {
  if (platform !== 'web' || isDev || !secure || !navigator?.serviceWorker) return 'skipped';
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  return 'registered';
}
