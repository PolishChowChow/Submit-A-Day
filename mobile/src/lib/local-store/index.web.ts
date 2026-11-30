import type { LocalKey } from './keys';

export { LocalKeys, type LocalKey } from './keys';

/**
 * Web version of local-store: the browser's localStorage. expo-sqlite on web would need
 * cross-origin isolation headers (COOP/COEP), which would break the GitHub sign-in popup.
 * `localStorage` is absent during server rendering, so every call is guarded.
 */
export const localStore = {
  get: async (key: LocalKey): Promise<string | null> =>
    globalThis.localStorage?.getItem(key) ?? null,
  set: async (key: LocalKey, value: string): Promise<void> => {
    globalThis.localStorage?.setItem(key, value);
  },
  remove: async (key: LocalKey): Promise<void> => {
    globalThis.localStorage?.removeItem(key);
  },
};
