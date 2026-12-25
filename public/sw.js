// Always uses the network when it is there, and the last copy of the app when it is not.
const CACHE = 'mayonix-1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('message', (e) => e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(e.data.map((u) => c.add(u))))))
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))) }
      return res
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error())),
  )
})
