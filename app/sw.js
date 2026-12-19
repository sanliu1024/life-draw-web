const version = 'life-draw-v5'
const files = ['./', './index.html', './app.js', './backup.js', './style.css', './192.png', './512.png', './app.webmanifest']
self.oninstall = event => event.waitUntil(caches.open(version).then(cache => cache.addAll(files)).then(() => self.skipWaiting()))
self.onactivate = event => event.waitUntil((async () => {
  await self.clients.claim()
  for (const name of ['life-draw-v1','life-draw-v2','life-draw-v3','life-draw-v4']) await caches.delete(name)
})())
self.onfetch = event => {
  if (event.request.method !== 'GET' || !files.some(file => new URL(file, self.location).href === event.request.url)) return
  event.respondWith(caches.open(version).then(async cache => {
    return await cache.match(event.request) || fetch(event.request)
  }))
}
