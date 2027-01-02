// Run: node src/statement.test.mjs
import assert from 'node:assert/strict'
import { eventsOp, spread, withEvents } from './ledger.js'
import { payments, statement } from './statement.js'

const on = { shop: 'Asha & Sons', today: '2027-01-10' }
const bill = (id, amount, due_date, more) => ({ id, amount, paid: 0, due_date, issued_date: '2027-01-01', ...more })
const who = (invoices, events = []) => ({ id: 'c', name: 'Ramesh Gupta', business: 'Gupta Store', invoices, events })
const pay = (c, amount, date, invoice_id) => withEvents(c, eventsOp('c', spread(c, [{ date, type: 'payment', invoice_id, text: `Paid ₹${amount}.`, amount }])).events)

// A payment of 1,000 covers three bills: the customer sees one payment, and the sums agree.
let c = who([bill('A', 300, '2027-01-02'), bill('B', 400, '2027-01-05', { issued_date: '2026-12-30', item: '2 *shirt*' }), bill('C', 900, '2027-01-20')])
c = pay(pay(c, 1000, '2027-01-08', 'A'), 50, '2027-01-08', 'C')
assert.equal(c.events.length, 4)
assert.deepEqual(payments(c), [{ date: '2027-01-08', amount: 1000 }, { date: '2027-01-08', amount: 50 }])
assert.equal(statement(c, on), `*Asha & Sons*
Account of Ramesh Gupta, 10 Jan

*Bills to pay*
• 1 Jan: ₹900, ₹350 paid, ₹550 left, due 20 Jan

*Payments received*
• 8 Jan: ₹50
• 8 Jan: ₹1,000

*Total to pay: ₹550*

If anything looks wrong, please tell us.`)

// Two equal payments on one day stay two. More than everything owed is still shown in full.
let two = who([bill('A', 100, '2027-01-02'), bill('B', 100, '2027-01-03'), bill('C', 100, '2027-01-04'), bill('D', 150, '2027-01-05')])
two = pay(pay(two, 200, '2027-01-08', 'A'), 200, '2027-01-08', 'C')
assert.deepEqual(payments(two).map((p) => p.amount), [200, 200])
two = pay(two, 500, '2027-01-09', 'D')
assert.match(statement(two, on), /• 9 Jan: ₹500\n[^]*\*Everything is paid\. Thank you!\*/)
assert.doesNotMatch(statement(two, on), /Bills to pay/)

// A long account stays short, and nothing drops out of the total. Another year is named.
const many = who(Array.from({ length: 14 }, (_, n) => bill('M' + n, 100, `2026-12-${10 + n}`, { issued_date: '2026-11-01' })), Array.from({ length: 9 }, (_, n) => ({ date: `2026-11-0${n + 1}`, type: 'payment', invoice_id: 'old', text: 'Paid', amount: 10 })))
const long = statement(many, on)
assert.match(long, /1 Nov 2026: ₹100, due 10 Dec 2026/)
assert.match(long, /• 4 more bills: ₹400/)
assert.match(long, /• Before that: ₹30/)
assert.match(long, /Total to pay: ₹1,400/)
assert.ok(encodeURIComponent(long).length < 2500)
assert.match(statement(who([bill('A', 300, '2027-01-02', { item: '2 *shirt*' })]), on), /₹300, 2  shirt, due/)
console.log('Statement checks passed.')
