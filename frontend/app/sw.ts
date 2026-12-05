import { defaultCache } from '@serwist/next/worker'
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist'
import { Serwist, NetworkOnly, StaleWhileRevalidate } from 'serwist'

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}
declare const self: WorkerGlobalScope

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // API responses can contain private or time-sensitive data.
    {
      matcher: ({ url }) => url.pathname === '/api' || url.pathname.startsWith('/api/'),
      handler: new NetworkOnly(),
    },
    // Exam pages and their RSC requests must always be fresh.
    {
      matcher: ({ url }) => /^\/[^/]+\/exam(?:\/|$)/.test(url.pathname),
      handler: new NetworkOnly(),
    },
    // Public pages — instant load, background refresh.
    {
      matcher: ({ url, request }) =>
        request.mode === 'navigate' &&
        ['/', '/about', '/contact', '/get-going'].includes(url.pathname),
      handler: new StaleWhileRevalidate({ cacheName: 'public-pages' }),
    },
    ...defaultCache,
  ],
})

serwist.addEventListeners()