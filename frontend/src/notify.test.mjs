// Run: node src/notify.test.mjs
import assert from 'node:assert/strict'
import { GET, keys, notify, real } from '../api/notify.js'

// The key stays the same from day to day, and follows the secret.
assert.deepEqual(keys('a'), keys('a'))
assert.notEqual(keys('a').publicKey, keys('b').publicKey)
assert.equal(Buffer.from(keys('a').publicKey, 'base64url').length, 65)
assert.equal(Buffer.from(keys('a').privateKey, 'base64url').length, 32)

// Only real notification services are called, whatever an owner wrote in the table.
for (const url of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-pn1p.notify.windows.com/w/?token=x']) assert.ok(real(url), url)
for (const url of ['https://evil.test/fcm.googleapis.com/', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/', 'https://fcm.googleapis.com@evil.test/', 'https://169.254.169.254/', 'https://evil.test/.push.apple.com/']) assert.ok(!real(url), url)

// A stand-in for the two tables.
const today = '2027-01-02'
const late = { id: 'c', name: 'Secretname', business: 'B', events: [], invoices: [{ id: 'I', amount: 5, paid: 0, due_date: '2026-12-20', issued_date: '2026-12-01' }] }
let phones, customers
const db = { from: (name) => {
  const wheres = []
  let act = 'select', set, range = [0, 1e9]
  const q = {
    select: () => q, order: () => q, range: (a, b) => { range = [a, b]; return q },
    eq: (k, v) => { wheres.push((r) => r[k] === v); return q },
    or: () => { wheres.push((r) => !r.sent_on || r.sent_on < today); return q },
    update: (v) => { act = 'update'; set = v; return q }, delete: () => { act = 'delete'; return q },
    then: (ok, no) => Promise.resolve().then(() => {
      const list = name === 'phones' ? phones : customers
      const hit = list.filter((r) => wheres.every((w) => w(r)))
      if (act === 'update') hit.forEach((r) => Object.assign(r, set))
      if (act === 'delete') phones = phones.filter((r) => !hit.includes(r))
      return { data: hit.map((r) => ({ ...r })).slice(range[0], range[1] + 1), error: null }
    }).then(ok, no),
  }
  return q
} }
const phone = (owner, n, more) => ({ owner, endpoint: `https://fcm.googleapis.com/fcm/send/${owner}${n}`, p256dh: 'k', auth: 'a', sent_on: null, ...more })
phones = [phone('o1', 1), phone('o1', 2, { sent_on: '2027-01-01' }), phone('o1', 3, { sent_on: today }), phone('o2', 1), phone('o3', 1), phone('o4', 1), phone('o5', 1, { endpoint: 'https://evil.test/x' })]
customers = ['o1', 'o3', 'o4', 'o5'].map((owner) => ({ owner, doc: late }))
const sent = []
const send = async (to, count) => {
  if (to.owner === 'o3') throw Object.assign(new Error(), { statusCode: 410 })
  if (to.owner === 'o4') throw Object.assign(new Error(), { statusCode: 500 })
  sent.push([to.owner, count])
}
const quiet = console.error
console.error = () => {}
assert.deepEqual(await notify(db, today, send), { sent: 2, nobody: 1, gone: 2, failed: 1 })
assert.deepEqual(sent, [['o1', 1], ['o1', 1]], 'both phones of one shop, and only a number')
assert.deepEqual(phones.map((p) => p.owner), ['o1', 'o1', 'o1', 'o2', 'o4'], 'dead and invented addresses are forgotten')
assert.equal(phones.at(-1).sent_on, null, 'a refused one can be tried again')
await notify(db, today, send)
assert.equal(sent.length, 2, 'never twice in a day')
console.error = quiet

delete process.env.CRON_SECRET
assert.equal((await GET(new Request('https://x.test/api/notify?key'))).status, 503)
assert.equal((await GET(new Request('https://x.test/api/notify'))).status, 401)
process.env.CRON_SECRET = 'right'
assert.deepEqual(await (await GET(new Request('https://x.test/api/notify?key'))).json(), { key: keys('right').publicKey })
assert.equal((await GET(new Request('https://x.test/api/notify'))).status, 401)
console.log('Notification checks passed.')
