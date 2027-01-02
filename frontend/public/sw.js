// Receives what the phone shares to Recall, and shows the morning notification. It never stores the app, so the app is never out of date.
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

// The morning notification. The server sends only a number, so no name ever shows on a locked screen.
const WORDS = {
  en: { some: (n) => `${n} ${n === 1 ? 'person' : 'people'} to contact today`, body: 'Tap to see who.' },
  hi: { some: (n) => `आज ${n} ${n === 1 ? 'ग्राहक' : 'ग्राहकों'} से बात करें`, body: 'कौन हैं, देखने के लिए दबाएँ।' },
}
self.addEventListener('push', (event) => event.waitUntil((async () => {
  const count = Math.max(1, Math.trunc(Number(event.data?.json().count)) || 1)
  const saved = await (await caches.open('recall-words')).match('/lang')
  const words = WORDS[await saved?.text()] ?? WORDS.en
  await self.registration.showNotification(words.some(count), { body: words.body, icon: '/icon-192.png', badge: '/badge.png', tag: 'morning' })
})()))
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/?mine#desk/round'))
})
