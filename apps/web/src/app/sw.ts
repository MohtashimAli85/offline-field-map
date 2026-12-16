/// <reference lib="webworker" />
import { defaultCache } from '@serwist/next/worker';
import type {
  BackgroundSyncQueue,
  PrecacheEntry,
  RouteMatchCallback,
  SerwistGlobalConfig,
} from 'serwist';
import {
  BackgroundSyncPlugin,
  CacheFirst,
  NetworkFirst,
  NetworkOnly,
  RangeRequestsPlugin,
  Serwist,
} from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const TILES_PATH = '/tiles/islamabad.pmtiles';
const TILES_CACHE = 'fieldmap-tiles-v1';
const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:4000';
const OUTBOX_TAG = 'fieldmap-outbox';
const API_PATHS = ['/places', '/areas', '/routes'];

const isApiGet: RouteMatchCallback = ({ url, request }) =>
  url.origin === API_ORIGIN &&
  request.method === 'GET' &&
  API_PATHS.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`));

const isApiWrite: RouteMatchCallback = ({ url, request }) =>
  url.origin === API_ORIGIN &&
  request.method === 'POST' &&
  API_PATHS.includes(url.pathname);

async function notifyClientsSynced() {
  const clients = await self.clients.matchAll({ type: 'window' });
  for (const client of clients) {
    client.postMessage({ type: 'OUTBOX_SYNCED' });
  }
}

const outboxPlugin = new BackgroundSyncPlugin(OUTBOX_TAG, {
  onSync: async ({ queue }) => {
    await queue.replayRequests();
    await notifyClientsSynced();
  },
});
const outboxQueue = (outboxPlugin as unknown as { _queue: BackgroundSyncQueue })._queue;

async function flushOutbox() {
  await outboxQueue.replayRequests();
  await notifyClientsSynced();
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(TILES_CACHE).then(async (cache) => {
      if (await cache.match(TILES_PATH)) return;
      const response = await fetch(TILES_PATH);
      if (response.ok) await cache.put(TILES_PATH, response);
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'FLUSH_OUTBOX') {
    event.waitUntil(flushOutbox());
  }
});

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ url }) => url.pathname === TILES_PATH,
      handler: new CacheFirst({
        cacheName: TILES_CACHE,
        plugins: [new RangeRequestsPlugin()],
      }),
    },
    {
      matcher: isApiGet,
      handler: new NetworkFirst({
        cacheName: 'fieldmap-api-v1',
        networkTimeoutSeconds: 3,
      }),
    },
    {
      method: 'POST',
      matcher: isApiWrite,
      handler: new NetworkOnly({
        plugins: [outboxPlugin],
      }),
    },
    ...defaultCache,
  ],
});

serwist.addEventListeners();
