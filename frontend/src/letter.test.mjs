// Run: node src/letter.test.mjs
import assert from 'node:assert/strict'
import { accepted, byRules, hideNumbers, newPhone, ownWords, savedBefore, sentOn, suggest } from './letter.js'
import { dayMeant } from './whatsapp.js'

const today = '2027-01-04'
const customer = { name: 'Ramesh Patil', business: 'Patil Stores', phone: '9876543210' }

// Only what the customer wrote this time is read.
const reply = `Sorry for the delay. I will pay Rs 5,000 on 10 January.
My new number is +91 98123 45678.

On Fri, 1 Jan 2027 at 17:05, Mauli Textiles <shop@example.com> wrote:
> I will pay tomorrow
> Please pay`
assert.equal(ownWords(reply), 'Sorry for the delay. I will pay Rs 5,000 on 10 January.\nMy new number is +91 98123 45678.')
const forwarded = `FYI
---------- Forwarded message ---------
From: Ramesh <r@example.com>
Date: Sat, Jan 2, 2027 at 9:15 AM
Subject: Payment
To: <shop@example.com>

Kal pakka bhej dunga`
assert.equal(ownWords(forwarded), 'Kal pakka bhej dunga')
assert.equal(sentOn(forwarded, today), '2027-01-02')
assert.equal(sentOn('Date: Sat, Jan 9, 2027 at 9:15 AM\n\nHi', today), null, 'not from the future')
assert.equal(sentOn('Date: 01/02/2027\n\nHi', today), null, 'could be either month')
assert.equal(sentOn('Kal pakka', today), null)
assert.equal(ownWords('> only a quote'), '> only a quote', 'never ends up empty')

// Phone and account numbers stay on this device. Amounts and dates do not get caught.
for (const n of ['9812345678', '+91 98123 45678', '098123-45678', '981 234 5678', '+919812345678', '123456789012'])
  assert.equal(hideNumbers(`call ${n} now`), 'call [number] now', n)
for (const ok of ['Rs 5,000 on 10-01-2027', '2027-01-10 50000', '₹1,00,000', 'INV-118'])
  assert.equal(hideNumbers(ok), ok)
assert.deepEqual(newPhone('My new number is 98123 45678', customer.phone), { value: '9812345678', sure: true })
assert.deepEqual(newPhone('Regards, Ramesh 98123 45678', customer.phone), { value: '9812345678', sure: false })
assert.equal(newPhone('Call me on +91 98765 43210', customer.phone), null, 'the saved number is not new')

for (const [said, day] of [['10 January', '2027-01-10'], ['January 10', '2027-01-10'], ['10th of Feb', '2027-02-10'], ['2 January', '2028-01-02'], ['10 Jan 2027', '2027-01-10'], ['31 Feb', null], ['10th', '2027-01-10'], ['kal', '2027-01-05']])
  assert.equal(dayMeant(said, today), day, said)

// Without AI.
const words = ownWords(reply)
const rows = suggest(byRules(hideNumbers(words), today), { customer, text: words })
assert.deepEqual(rows.map((r) => [r.kind, r.value, r.on]), [['promise', '2027-01-10', true], ['phone', '9812345678', true]])

// With AI: a payment waits for the owner and goes before the promise. Two promised days become one to watch.
const event = (type, text, more) => ({ date: today, type, text, ...more })
const found = {
  events: [
    event('promise', 'The rest on 25 January.', { promise_date: '2027-01-25' }),
    event('promise', 'I will pay 5000 on 10 January.', { promise_date: '2027-01-10' }),
    event('payment', 'I sent 2000 today.', { amount: 2000 }),
  ],
  details: { business: 'Patil and Sons', name: 'ramesh patil' },
}
const list = suggest(found, { customer, text: 'x' })
assert.deepEqual(list.map((r) => [r.kind, r.value, r.on]), [['payment', 2000, false], ['promise', '2027-01-10', true], ['business', 'Patil and Sons', true]])
assert.ok(list[1].text.includes('25 January') && list[1].text.includes('10 January'))
const kept = accepted(list, { invoiceId: 'I1', movedFrom: '2027-01-05' })
assert.deepEqual(kept.events.map((e) => [e.type, e.promise_date, e.moved_from, e.invoice_id]), [['promise', '2027-01-10', '2027-01-05', 'I1']], 'an unticked payment is not saved')
assert.deepEqual(kept.set, { business: 'Patil and Sons' })
const all = accepted(list.map((r) => ({ ...r, on: true })), { invoiceId: 'I1' }).events
assert.deepEqual(all.map((e) => e.type), ['payment', 'promise'])
assert.equal(suggest(found, { customer, text: 'x', saved: () => true }).length, 1, 'what is already saved is not offered again')

const told = { events: [event('promise', 'a', { promise_date: '2027-01-09' }), event('payment', 'b', { amount: 5 })] }
assert.equal(savedBefore(told, event('promise', 'other words', { promise_date: '2027-01-09' })), true)
assert.equal(savedBefore(told, event('promise', 'a', { promise_date: '2027-01-12' })), false, 'a second promise on one day can name another day')
assert.equal(savedBefore(told, event('payment', 'c', { amount: 6 })), false)

console.log('Letter checks passed.')
