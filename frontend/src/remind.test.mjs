// Run: node src/remind.test.mjs
import assert from 'node:assert/strict'
import { GET, letter } from '../api/remind.js'
import * as stop from '../api/stop.js'

const bill = (due_date, paid = 0) => [{ id: 'I1', amount: 500, paid, due_date, issued_date: '2026-12-01' }]
const person = (name, due, events = [], paid) => ({ id: name, name, business: name, invoices: bill(due, paid), events })
const about = { shop: 'Asha <b>& Sons', site: 'https://x.test', stop: 's1' }
const write = (list) => letter(list, '2027-01-01', about)

const mail = write([
  person('Secretname', '2026-12-20'),
  person('Callme', '2026-12-20', [{ type: 'reply', invoice_id: 'I1', date: '2026-12-21', text: 'I dispute this bill' }]),
  person('Later', '2027-02-01'),
  person('Paid', '2026-12-20', [], 500),
])
assert.equal(mail.subject, '2 people to contact today')
assert.match(mail.html, /1 message, 1 call\./)
assert.doesNotMatch(mail.html, /Secretname|Callme|500|<b>/) // no customers, no amounts, no markup from a shop name
assert.match(mail.html, /api\/stop\?id=s1/)
assert.equal(write([person('A', '2026-12-20')]).subject, '1 person to contact today')
assert.equal(write([person('Later', '2027-02-01')]), null)
assert.equal(write([]), null)

// Nobody can start it without the secret, even when none is set.
const call = (key) => GET(new Request('https://x.test/api/remind', { headers: key ? { authorization: key } : {} }))
delete process.env.CRON_SECRET
for (const key of [null, 'Bearer undefined', 'Bearer ']) assert.equal((await call(key)).status, 401)
process.env.CRON_SECRET = 'right'
assert.equal((await call('Bearer wrong')).status, 401)
assert.equal((await call('Bearer right')).status, 500) // allowed in, but nothing is set up

assert.equal(stop.GET(new Request('https://x.test/api/stop?id=1%27or')).status, 400)
assert.equal((await stop.POST(new Request('https://x.test/api/stop', { method: 'POST' }))).status, 400)
console.log('Reminder checks passed.')
