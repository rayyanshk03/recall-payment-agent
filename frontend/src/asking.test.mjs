// Run: node src/asking.test.mjs
// What one message asks for when a customer has several bills.
import assert from 'node:assert/strict'
import { advise, asking } from './advice.js'
import { askFor } from './pay.js'
import { planRound } from './round.js'

const today = '2027-01-10'
const bill = (id, amount, due_date, paid = 0) => ({ id, amount, paid, due_date, issued_date: '2026-12-01' })
const who = (invoices, events = []) => ({ id: 'c', name: 'Ramesh Gupta', business: 'Gupta Store', invoices, events })
const asks = (c) => { const a = asking(c, today); return a && [a.bills.map((b) => b.id).join(), a.amount] }
const A = bill('A', 500, '2027-01-05'), B = bill('B', 700, '2027-01-02', 100), C = bill('C', 900, '2027-01-20'), D = bill('D', 50, '2027-01-20')

assert.equal(asks(who([])), null)
assert.equal(asks(who([bill('P', 10, '2027-01-01', 10)])), null, 'paid bills are not asked for')
assert.deepEqual(asks(who([A, B, C])), ['B,A', 1100], 'all the overdue bills, never one that is not due yet')
assert.deepEqual(asks(who([C, D, bill('E', 5, '2027-01-21')])), ['C,D', 950], 'nothing late: the ones due on the next day')
assert.deepEqual(asks(who([bill('X', 0.1, '2027-01-01'), bill('Y', 0.2, '2027-01-01')])), ['X,Y', 0.3])

const said = (type, invoice_id, more) => ({ date: '2027-01-08', type, invoice_id, text: type === 'reply' ? 'They dispute the quantity' : 'x', ...more })
assert.deepEqual(asks(who([A, B], [said('reply', 'A')])), ['B', 600], 'a disputed bill is left out')
assert.deepEqual(asks(who([A, B], [said('reply', 'B')])), ['B', 600], 'a message about a dispute is about that bill')
assert.deepEqual(asks(who([A, B], [said('promise', 'A', { promise_date: '2027-01-12' })])), ['B', 600], 'a promised day is waited for')
assert.deepEqual(asks(who([A, B], [said('promise', 'A', { promise_date: '2027-01-09' })])), ['B,A', 1100], 'until it has passed')

// The words, the link and the round all use the same amount.
const three = who([A, B, C])
const advice = advise(three, today, true)
assert.equal(advice.message, 'Hi Ramesh, ₹1,100 (2 bills) is overdue. Please pay at the earliest. Thank you.')
assert.equal(askFor(advice, asking(three, today).amount), 1100)
assert.match(advise(who([A]), today, true).message, /₹500 is overdue/)
assert.match(advise(who([C, D]), today, true).message, /₹950 \(2 bills\) is due on 20 Jan/)
const small = { ...who([bill('S', 1000, '2027-01-01')]), id: 's' }
assert.deepEqual(planRound([small, three], today).map((p) => p.customer.id), ['c', 's'], 'the most to collect comes first')
console.log('Asking checks passed.')
