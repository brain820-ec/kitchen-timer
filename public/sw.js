// Pages: network first, so updates arrive. Everything else: cache first (built files have hashed names).
const CACHE = 'gobble-v2'
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const res = await fetch('./', { cache: 'reload' })
    const html = await res.clone().text()
    await cache.put('./', res)
    const files = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(m => m[1])
    await cache.addAll(files)
    // Fonts are only named inside the stylesheet
    for (const css of files.filter(f => f.endsWith('.css'))) {
      const url = new URL(css, location.href)
      const text = await (await cache.match(css)).text()
      await cache.addAll([...text.matchAll(/url\(([^)]+\.woff2)\)/g)].map(m => new URL(m[1].replace(/["']/g, ''), url).href))
    }
    self.skipWaiting()
  })())
})
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch', e => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  const save = async (key, res) => {
    if (res.ok) await (await caches.open(CACHE)).put(key, res.clone())
    return res
  }
  if (request.mode === 'navigate')
    e.respondWith(fetch(request).then(r => save('./', r)).catch(() => caches.match('./')))
  else
    e.respondWith(caches.match(request).then(hit => hit || fetch(request).then(r => save(request, r))))
})
