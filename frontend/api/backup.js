// A full copy of every shop, each night, kept outside the database. Vercel calls this once a day (see vercel.json).
// Each copy is a new private file that deletes itself after 30 days. database/restore.mjs brings one back.
import { gunzipSync, gzipSync } from 'node:zlib'
import { get, put } from '@vercel/blob'
import { brevo } from './remind.js'
import { allowed, answer, database, everything } from './_shared.js'

const DAYS = 30
const AT_ONCE = 1000

// The shop's email is kept too: in a new database the same person gets a new id.
async function shops(db) {
  const list = []
  for (let page = 1; ; page++) {
    const { users } = await answer(db.auth.admin.listUsers({ page, perPage: AT_ONCE }))
    list.push(...users.map((u) => ({ id: u.id, email: u.email, shop_name: u.user_metadata?.shop_name, upi_id: u.user_metadata?.upi_id })))
    if (users.length < AT_ONCE) return list
  }
}

// Someone may add or delete a customer while the pages are read, which can skip a row. Then read again.
async function customers(db) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const rows = await everything(() => db.from('customers').select('owner, id, doc, version, created_at').order('owner').order('id'))
    const { count, error } = await db.from('customers').select('id', { count: 'exact', head: true })
    if (error) throw error
    if (count === rows.length && new Set(rows.map((r) => `${r.owner} ${r.id}`)).size === count) return rows
  }
  throw new Error('The customers kept changing while they were copied')
}

export const files = {
  write: (name, body) => put(name, body, { access: 'private', contentType: 'application/gzip', ttlDays: DAYS }),
  read: async (name) => Buffer.from(await new Response((await get(name, { access: 'private', useCache: false })).stream).arrayBuffer()),
}

export async function backup(db, store, now = new Date()) {
  const copy = { format: 1, made_at: now.toISOString(), shops: await shops(db), customers: await customers(db) }
  const text = JSON.stringify(copy)
  const name = `daily/${copy.made_at.slice(0, 19).replaceAll(':', '-')}.json.gz`
  await store.write(name, gzipSync(text))
  // A copy that cannot be opened is no copy.
  if (gunzipSync(await store.read(name)).toString() !== text) throw new Error('The saved copy is not the same as what was sent')
  return { name, shops: copy.shops.length, customers: copy.customers.length }
}

export async function GET(request) {
  if (!allowed(request)) return new Response('Not allowed', { status: 401 })
  try {
    const done = await backup(database(), files)
    console.log('Backup saved:', JSON.stringify(done))
    return Response.json(done)
  } catch (error) {
    console.error('Backup failed:', error.code ?? error.name, error.message)
    // A backup that stops quietly is found out on the day it is needed.
    await brevo({ to: process.env.REMINDER_FROM, subject: 'Recall backup failed', html: '<p>Last night’s copy of the shops was not saved. Open the Recall project in Vercel, then Logs, to see why.</p>' }).catch(() => {})
    return Response.json({ failed: true }, { status: 500 })
  }
}
