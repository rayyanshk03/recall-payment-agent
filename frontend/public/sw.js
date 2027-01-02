// Receives what the phone shares to Recall, and nothing else. It never stores the app, so the app is never out of date.
// The chat stays on this phone: src/share.js reads it once and removes it.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'POST' || new URL(event.request.url).pathname !== '/share') return
  event.respondWith((async () => {
    try {
      const form = await event.request.formData()
      const file = form.getAll('chat').find((f) => f.size && /\.(txt|zip)$/i.test(f.name)) ?? form.getAll('chat').find((f) => f.size)
      const headers = { 'x-name': encodeURIComponent(file?.name ?? ''), 'x-at': String(Date.now()) }
      const box = await caches.open('recall-shared')
      await box.put('/shared', new Response(file ?? form.get('text') ?? form.get('title') ?? '', { headers }))
    } catch {
      /* nothing arrived: the shop still opens */
    }
    return Response.redirect('/?mine#desk', 303)
  })())
})
