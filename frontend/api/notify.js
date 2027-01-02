// The morning notification: "3 people to contact today". Vercel calls this once a day (see vercel.json).
// It sends one number to each phone that asked. The words are added on the phone, by public/sw.js.
import { createECDH, hkdfSync } from 'node:crypto'
import { sendNotification } from 'web-push'
import { contacts } from './remind.js'
import { allowed, answer, database, everything } from './_shared.js'

// Phones accept messages only from the key they were given when they signed up. It is made from CRON_SECRET,
// so there is no extra key to look after. If that secret changes, each phone signs up again when Recall is opened.
export function keys(secret = process.env.CRON_SECRET) {
  const own = Buffer.from(hkdfSync('sha256', secret, '', 'recall morning notification', 32))
  const pair = createECDH('prime256v1')
  pair.setPrivateKey(own)
  return { publicKey: pair.getPublicKey('base64url'), privateKey: own.toString('base64url') }
}

// Owners write these addresses, so only the real notification services are ever called.
const SERVICE = /^https:\/\/(?:fcm\.googleapis\.com|[a-z0-9-]+\.google\.com\/fcm|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//
export const real = (endpoint) => SERVICE.test(endpoint)
const PHONES = 10 // for one owner

const HOURS = 3600
export const push = (phone, count, site) =>
  sendNotification({ endpoint: phone.endpoint, keys: { p256dh: phone.p256dh, auth: phone.auth } }, JSON.stringify({ count }), {
    vapidDetails: { subject: site, ...keys() },
    TTL: 10 * HOURS, // a phone that is off until evening gets nothing, not yesterday's number
    urgency: 'high',
    timeout: 15000,
  })

async function tell(db, phone, count, today, send) {
  const row = (query) => query.eq('owner', phone.owner).eq('endpoint', phone.endpoint)
  if (!real(phone.endpoint)) {
    await answer(row(db.from('phones').delete()))
    return 'gone'
  }
  // Mark the day first. Vercel can call twice, and only one call gets the row.
  const mine = await answer(row(db.from('phones').update({ sent_on: today })).or(`sent_on.is.null,sent_on.lt.${today}`).select('owner'))
  if (!mine.length) return 'nobody'
  try {
    await send(phone, count)
    return 'sent'
  } catch (error) {
    if (error.statusCode === 404 || error.statusCode === 410) { // turned off in the phone's settings, or uninstalled
      await answer(row(db.from('phones').delete()))
      return 'gone'
    }
    console.error('Notification refused:', error.statusCode ?? error.code ?? error.name)
    await answer(row(db.from('phones').update({ sent_on: phone.sent_on })))
    return 'failed'
  }
}

export async function notify(db, today, send) {
  const waiting = await everything(() => db.from('phones').select('owner, endpoint, p256dh, auth, sent_on').or(`sent_on.is.null,sent_on.lt.${today}`).order('owner').order('created_at', { ascending: false }).order('endpoint'))
  const owners = [...Map.groupBy(waiting, (phone) => phone.owner)]
  const total = { sent: 0, nobody: 0, gone: 0, failed: 0 }
  for (let i = 0; i < owners.length; i += 5)
    await Promise.all(owners.slice(i, i + 5).map(async ([owner, phones]) => {
      try {
        const rows = await everything(() => db.from('customers').select('doc').eq('owner', owner).order('id'))
        const count = contacts(rows.map((r) => r.doc), today).length
        if (!count) return void (total.nobody += phones.length)
        for (const phone of phones.slice(0, PHONES)) total[await tell(db, phone, count, today, send)]++
      } catch (error) {
        console.error('Notification failed:', error.code ?? error.name, error.message)
        total.failed++ // one shop's trouble must not stop the others
      }
    }))
  return total
}

export async function GET(request) {
  // The public half of the key. A phone needs it to sign up, and it is made to be public.
  if (new URL(request.url).searchParams.has('key')) return process.env.CRON_SECRET ? Response.json({ key: keys().publicKey }) : new Response('Not set up', { status: 503 })
  if (!allowed(request)) return new Response('Not allowed', { status: 401 })
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
  const site = host ? `https://${host}` : new URL(request.url).origin
  const total = await notify(database(), today, (phone, count) => push(phone, count, site))
  console.log('Notifications:', JSON.stringify(total))
  return Response.json(total, { status: total.failed ? 500 : 200 })
}
