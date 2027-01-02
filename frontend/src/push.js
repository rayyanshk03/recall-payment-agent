// The morning notification on this phone. The server part is api/notify.js.
import { account, phones } from './auth.js'
import { lang } from './i18n.js'

const KEY = 'recall-morning' // whose notifications this phone wants
const wanted = (next) => {
  try {
    if (next === undefined) return localStorage.getItem(KEY) === account?.id
    if (next) localStorage.setItem(KEY, account.id)
    else localStorage.removeItem(KEY)
  } catch {
    /* storage unavailable */
  }
  return false
}
const worker = async () => ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? navigator.serviceWorker.getRegistration() : undefined)
const serverKey = async () => {
  const response = await fetch('/api/notify?key', { signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw new Error('No notifications here')
  return (await response.json()).key
}
const text = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
// The worker writes the words, and cannot see which language was chosen.
const tellLanguage = async () => (await caches.open('recall-words')).put('/lang', new Response(lang))

async function signUp(registration, known = []) {
  const key = await serverKey()
  let phone = await registration.pushManager.getSubscription()
  if (phone && text(phone.options.applicationServerKey) !== key) {
    await phone.unsubscribe()
    phone = null
  }
  // The browser asks its own service for an address. On weak internet that can hang without ever failing.
  phone ??= await Promise.race([
    registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }),
    new Promise((_, no) => setTimeout(() => no(new Error('No answer from the notification service')), 40000)),
  ])
  const { endpoint, keys } = phone.toJSON()
  if (!known.some((p) => p.endpoint === endpoint)) await phones.add({ endpoint, p256dh: keys.p256dh, auth: keys.auth })
  await tellLanguage()
}

// True, false, or null when this phone cannot do it.
export async function isOn() {
  const registration = await worker()
  if (!registration || !account) return null
  const known = await phones.list() // throws before the table exists, which hides the switch
  if (!wanted() || Notification.permission !== 'granted') return false
  await signUp(registration, known) // phones change their address now and then, so this keeps ours right
  return true
}

// Returns 'on', or 'blocked' when the phone said no.
export async function turnOn() {
  if ((await Notification.requestPermission()) !== 'granted') return 'blocked'
  const registration = await worker()
  await signUp(registration)
  wanted(true)
  return 'on'
}

export async function turnOff() {
  wanted(false)
  const phone = await (await worker())?.pushManager.getSubscription()
  if (phone) {
    const { endpoint } = phone
    await phone.unsubscribe() // from here on this phone is quiet, and the server forgets a dead address by itself
    await phones.remove(endpoint).catch(() => {})
  }
}
