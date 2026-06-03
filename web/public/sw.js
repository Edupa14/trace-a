const CACHE = 'trace-a-v1'
const APP_SHELL = ['/', '/traces', '/projects/logs', '/projects/http', '/projects/history', '/projects/envs']

// Install: cache the app shell
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(APP_SHELL)).then(() => self.skipWaiting())
  )
})

// Activate: remove old caches
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  )
})

// Fetch: network-first for API, cache-first for app shell
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)

  // Never cache API, SSE, or external requests
  if (url.pathname.startsWith('/api/') || e.request.headers.get('accept') === 'text/event-stream') {
    return
  }

  // App shell: cache-first, fallback to network
  e.respondWith(
    caches.match(e.request).then(cached => {
      const networkFetch = fetch(e.request).then(res => {
        if (res.ok && e.request.method === 'GET') {
          const clone = res.clone()
          caches.open(CACHE).then(c => c.put(e.request, clone))
        }
        return res
      }).catch(() => cached)
      return cached || networkFetch
    })
  )
})
