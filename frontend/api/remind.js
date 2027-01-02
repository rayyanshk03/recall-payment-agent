// The morning email: "3 people to contact today". Vercel calls this once a day (see vercel.json).
// It goes only to shops that asked, and never names a customer.
import { planRound } from '../src/round.js'
import { allowed, answer, database, escape, everything } from './_shared.js'

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`

// What to do today, for everyone who should not be left alone.
export const contacts = (customers, today) => planRound(customers, today).map((p) => p.decision.action).filter((a) => a !== 'wait')

// Null when there is nobody to contact: then no email goes out.
export function letter(customers, today, { shop, site, stop }) {
  const doing = contacts(customers, today)
  if (!doing.length) return null
  const count = (action) => doing.filter((a) => a === action).length
  const parts = [
    count('send') && many(count('send'), 'message', 'messages'),
    count('call') && many(count('call'), 'call', 'calls'),
    count('visit') && many(count('visit'), 'visit', 'visits'),
  ].filter(Boolean)
  const subject = `${many(doing.length, 'person', 'people')} to contact today`
  return {
    subject,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:24px;background:#f4f2ec;color:#141518;font:17px/1.5 system-ui,sans-serif">
<div style="max-width:520px;margin:0 auto;padding:32px;background:#d6ff6b;border-radius:24px">
<p style="margin:0 0 8px">${escape(shop)}</p>
<h1 style="margin:0 0 12px;font-size:36px;line-height:1.05">${subject}</h1>
<p style="margin:0 0 24px">${parts.join(', ')}.</p>
<a href="${site}/?mine#desk/round" style="display:inline-block;padding:14px 24px;background:#141518;color:#fff;border-radius:99px;text-decoration:none;font-weight:600">See who</a>
</div>
<p style="max-width:520px;margin:20px auto 0;font-size:14px">You turned this email on in Recall. <a href="${site}/api/stop?id=${stop}" style="color:#141518">Stop this email</a></p>
</body></html>`,
  }
}

// True when the email service took it, false when it refused. Throws when nobody can tell.
export async function brevo({ to, subject, html }) {
  const response = await fetch(process.env.BREVO_URL ?? 'https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'Recall', email: process.env.REMINDER_FROM }, to: [{ email: to }], subject, htmlContent: html }),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) console.error('Email refused:', response.status, (await response.json().catch(() => ({}))).code)
  return response.ok
}

async function remind(db, { owner, stop, sent_on: before }, today, site) {
  const rows = await everything(() => db.from('customers').select('doc').eq('owner', owner).order('id'))
  const { data, error } = await db.auth.admin.getUserById(owner)
  if (error) throw error
  const mail = letter(rows.map((r) => r.doc), today, { shop: data.user.user_metadata?.shop_name || 'Your shop', site, stop })
  if (!mail || !data.user.email) return 'nobody'

  // Mark the day first. Vercel can call twice, and only one call gets the row.
  const free = `sent_on.is.null,sent_on.lt.${today}`
  const mine = await answer(db.from('reminders').update({ sent_on: today }).eq('owner', owner).or(free).select('owner'))
  if (!mine.length) return 'nobody'
  if (await brevo({ to: data.user.email, ...mail })) return 'sent'
  await answer(db.from('reminders').update({ sent_on: before }).eq('owner', owner))
  return 'failed'
}

export async function GET(request) {
  if (!allowed(request)) return new Response('Not allowed', { status: 401 })
  const missing = ['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'BREVO_API_KEY', 'REMINDER_FROM'].filter((name) => !process.env[name])
  if (missing.length) return Response.json({ missing }, { status: 500 })

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
  const site = host ? `https://${host}` : new URL(request.url).origin
  const db = database()
  const waiting = await everything(() => db.from('reminders').select('owner, stop, sent_on').or(`sent_on.is.null,sent_on.lt.${today}`).order('owner'))

  const total = { sent: 0, nobody: 0, failed: 0 }
  for (let i = 0; i < waiting.length; i += 5)
    await Promise.all(waiting.slice(i, i + 5).map(async (row) => {
      const result = await remind(db, row, today, site).catch((error) => {
        console.error('Reminder failed:', error.code ?? error.name, error.message)
        return 'failed' // one shop's trouble must not stop the others
      })
      total[result]++
    }))
  return Response.json(total, { status: total.failed ? 500 : 200 })
}
