import Storage from 'expo-sqlite/kv-store';

import type { LocalKey } from './keys';

export { LocalKeys, type LocalKey } from './keys';

/**
 * Device-local key-value store for app state that isn't secret (e.g. today's ticks). Backed by
 * SQLite on iOS and Android (`expo-sqlite/kv-store`), so it survives restarts and has no size
 * limit worth worrying about. Web: see index.web.ts. Secrets (the auth token) stay in
 * `@/lib/storage` (Keychain / Keystore).
 */
export const localStore = {
  get: (key: LocalKey): Promise<string | null> => Storage.getItemAsync(key),
  set: (key: LocalKey, value: string): Promise<void> => Storage.setItemAsync(key, value),
  remove: async (key: LocalKey): Promise<void> => {
    await Storage.removeItemAsync(key);
  },
};
