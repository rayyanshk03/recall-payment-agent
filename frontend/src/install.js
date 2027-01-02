// Chrome says once, early, that Recall can be installed. Kept here until the owner presses the button.
let offer = null
const listeners = new Set()
const tell = (next) => {
  offer = next
  listeners.forEach((f) => f())
}
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    tell(event)
  })
  window.addEventListener('appinstalled', () => tell(null))
  // Android needs this to hand over a chat. See public/sw.js.
  if (import.meta.env?.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
}
export const watch = (f) => {
  listeners.add(f)
  return () => listeners.delete(f)
}
export const offered = () => offer
export async function install() {
  const event = offer
  tell(null) // one offer can be used once
  await event?.prompt()
}
export const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
export const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
