/// <reference types="node" />
// Reads files from public/ with Node (Jest runs in Node), so this test needs Node's types.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

/**
 * Runs public/sw.js in an isolated context with a fake browser: `self`, `caches`, `fetch`.
 * Checks what it caches and what it never touches (the API).
 */
const SW_SOURCE = readFileSync(join(__dirname, '..', '..', '..', '..', 'public', 'sw.js'), 'utf8');
const ORIGIN = 'https://app.example.com';

type FakeResponse = { ok: boolean; body: string; clone: () => FakeResponse };
const response = (body: string, ok = true): FakeResponse => ({
  ok,
  body,
  clone: () => response(body, ok),
});

function loadServiceWorker({ online = true } = {}) {
  const stores = new Map<string, Map<string, FakeResponse>>();
  const keyOf = (request: string | { url: string }) =>
    new URL(typeof request === 'string' ? request : request.url, ORIGIN).href;
  const caches = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        put: async (request: string | { url: string }, res: FakeResponse) => {
          store.set(keyOf(request), res);
        },
        addAll: async (urls: string[]) => {
          for (const url of urls) store.set(keyOf(url), response(`shell:${url}`));
        },
      };
    },
    match: async (request: string | { url: string }) => {
      for (const store of stores.values()) {
        const hit = store.get(keyOf(request));
        if (hit) return hit;
      }
      return undefined;
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const network = jest.fn(async (request: string | { url: string }) => {
    if (!online) throw new TypeError('Failed to fetch');
    return response(`network:${keyOf(request)}`);
  });
  const listeners: Record<string, (event: unknown) => void> = {};
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      listeners[type] = listener;
    },
    skipWaiting: jest.fn(async () => {}),
    clients: { claim: jest.fn(async () => {}) },
  };
  runInNewContext(SW_SOURCE, { self, caches, fetch: network, URL, Promise });

  /** Dispatches a fetch; resolves with the worker's response, or null if it let the browser handle it. */
  async function request(url: string, { mode = 'cors', method = 'GET' } = {}) {
    let responded: Promise<FakeResponse> | null = null;
    listeners.fetch!({
      request: { url: new URL(url, ORIGIN).href, mode, method },
      respondWith: (value: Promise<FakeResponse>) => {
        responded = value;
      },
    });
    // Assigned inside the callback above, which TypeScript can't see.
    const result = responded as Promise<FakeResponse> | null;
    return result ? await result : null;
  }

  async function lifecycle(type: 'install' | 'activate') {
    let work: Promise<unknown> = Promise.resolve();
    listeners[type]!({ waitUntil: (value: Promise<unknown>) => (work = value) });
    await work;
  }

  return { request, lifecycle, network, stores, setOnline: (value: boolean) => (online = value) };
}

describe('service worker', () => {
  it('caches the app shell on install', async () => {
    const sw = loadServiceWorker();
    await sw.lifecycle('install');
    const cached = [...sw.stores.values()].flatMap((store) => [...store.keys()]);
    expect(cached).toEqual(
      expect.arrayContaining([`${ORIGIN}/`, `${ORIGIN}/manifest.webmanifest`])
    );
  });

  it('never handles API calls (another origin): they always go to the network, uncached', async () => {
    const sw = loadServiceWorker();
    expect(await sw.request('https://api.example.com/api/days')).toBeNull();
    expect(await sw.request('https://api.example.com/api/days', { method: 'POST' })).toBeNull();
    expect(sw.stores.size).toBe(0);
  });

  it('leaves non-GET requests alone', async () => {
    const sw = loadServiceWorker();
    expect(await sw.request('/anything', { method: 'POST' })).toBeNull();
  });

  it('serves hashed bundles from the cache after the first load (they never change)', async () => {
    const sw = loadServiceWorker();
    const bundle = '/_expo/static/js/web/entry-abc123.js';

    expect((await sw.request(bundle))!.body).toBe(`network:${ORIGIN}${bundle}`);
    sw.setOnline(false);
    expect((await sw.request(bundle))!.body).toBe(`network:${ORIGIN}${bundle}`); // from the cache
    expect(sw.network).toHaveBeenCalledTimes(1); // cache first: the second load never hit the network
  });

  it('loads pages from the network when online, and from the cached shell when offline', async () => {
    const sw = loadServiceWorker();
    await sw.lifecycle('install');

    expect((await sw.request('/days/42', { mode: 'navigate' }))!.body).toBe(
      `network:${ORIGIN}/days/42`
    );

    sw.setOnline(false);
    // Any route is the same single-page app: the cached index.html.
    expect((await sw.request('/settings', { mode: 'navigate' }))!.body).toBe(
      `network:${ORIGIN}/days/42`
    );
  });

  it('drops caches from older versions when a new one activates', async () => {
    const sw = loadServiceWorker();
    await sw.lifecycle('install');
    sw.stores.set('static-v0-old', new Map());
    await sw.lifecycle('activate');
    expect([...sw.stores.keys()].some((name) => name.includes('v0-old'))).toBe(false);
  });
});
