// Run: node src/ledger.test.mjs
import assert from 'node:assert/strict'
import { addOp, billOp, clearOp, createLedger, editOp, eventsOp, findSame, redateOp, spread, unbillOp, withDate, withEdit, withEvents } from './ledger.js'
import { openInvoice } from './advice.js'

const ramesh = () => ({ id: 'c1', name: 'Ramesh', business: 'Cloth', invoices: [{ id: 'I1', amount: 1000, paid: 0, due_date: '2027-01-01' }], events: [] })
const pay = (amount, date = '2027-01-02') => ({ date, type: 'payment', invoice_id: 'I1', text: 'Paid', amount })

// A small database. `net` can be cut, or lose the answer after the change is saved.
const database = () => {
  const rows = new Map()
  const net = { down: false, loseAnswer: 0, before: null }
  const call = (f) => async (...args) => {
    await null
    if (net.down) throw new Error('offline')
    const before = net.before
    if (f === swap && before) { net.before = null; await before() }
    const out = structuredClone(f(...args))
    if (net.loseAnswer && f !== all && f !== get) { net.loseAnswer--; throw new Error('answer lost') }
    return out
  }
  const all = () => [...rows.values()].map((r) => r.doc)
  const get = (id) => rows.get(id) ?? null
  const add = (c) => { if (!rows.has(c.id)) rows.set(c.id, { doc: structuredClone(c), version: 1 }) }
  const swap = (id, version, doc) => rows.get(id)?.version === version && !!rows.set(id, { doc: structuredClone(doc), version: version + 1 })
  const remove = (ids) => ids.forEach((id) => rows.delete(id))
  return { net, rows, remote: { all: call(all), get: call(get), add: call(add), swap: call(swap), remove: call(remove) } }
}
const phone = (remote) => {
  let kept = JSON.stringify({ list: [], ops: [] })
  return createLedger({ remote, box: { read: () => JSON.parse(kept), write: (v) => { kept = JSON.stringify(v) } } })
}
const paid = (c) => c.invoices[0].paid

const db = database()
const a = phone(db.remote), b = phone(db.remote)
a.change(addOp(ramesh()))
assert.equal(a.customers().length, 1, 'shown at once')
await a.sync()
await b.sync()
assert.equal(b.customers()[0].name, 'Ramesh', 'the second phone sees it')

// No internet: nothing is lost, and it goes up later.
db.net.down = true
a.change(eventsOp('c1', [pay(100)]))
assert.equal(await a.sync(), false)
assert.equal(a.waiting(), 1)
assert.equal(paid(a.customers()[0]), 100, 'the owner still sees it')
db.net.down = false
assert.equal(await a.sync(), true)
assert.equal(a.waiting(), 0)

// The database saved it but the answer was lost: trying again must not take the money twice.
db.net.loseAnswer = 1
a.change(eventsOp('c1', [pay(200)]))
await a.sync()
await a.sync()
assert.equal(paid(db.rows.get('c1').doc), 300, 'counted once')

// Two phones record a payment on the same bill at the same moment.
b.change(eventsOp('c1', [pay(50)]))
await b.sync()
db.net.before = async () => { b.change(eventsOp('c1', [pay(25)])); await b.sync() }
a.change(eventsOp('c1', [pay(10)]))
await a.sync()
await b.sync()
assert.equal(paid(db.rows.get('c1').doc), 385, 'both are kept')
assert.deepEqual(a.customers(), b.customers())

// The same payment made twice on purpose is two payments.
a.change(eventsOp('c1', [pay(5)]), eventsOp('c1', [pay(5)]))
await a.sync()
assert.equal(paid(a.customers()[0]), 395)

// Changes made while another is being sent are kept, in order.
for (let i = 0; i < 20; i++) a.change(eventsOp('c1', [pay(1)]))
await a.sync()
assert.equal(a.waiting(), 0)
assert.equal(paid(db.rows.get('c1').doc), 415)

// Never more than the bill, and older events go in their place.
assert.equal(paid(withEvents(ramesh(), eventsOp('c1', [pay(5000)]).events)), 1000)
assert.deepEqual(withEvents(ramesh(), eventsOp('c1', [pay(1, '2027-01-09'), pay(1, '2027-01-03')]).events).events.map((e) => e.date), ['2027-01-03', '2027-01-09'])

// Clearing removes only what this phone could see. An event for a removed customer does not bring it back.
b.change(addOp({ ...ramesh(), id: 'c2' }))
await b.sync()
a.change(clearOp(['c1']))
await a.sync()
assert.deepEqual(a.customers().map((c) => c.id), ['c2'])
b.change(eventsOp('c1', [pay(1)]))
await b.sync()
assert.deepEqual([...db.rows.keys()], ['c2'])
assert.equal(b.waiting(), 0)

// Two phones edit different things while a payment comes in: all three are kept.
const db2 = database()
const x = phone(db2.remote), y = phone(db2.remote)
x.change(addOp(ramesh()))
await x.sync(); await y.sync()
db2.net.before = async () => { y.change(editOp('c1', { phone: '9876543210' }), eventsOp('c1', [pay(300)])); await y.sync() }
x.change(editOp('c1', { name: 'Ramesh K' }, { id: 'I1', amount: 1200 }))
await x.sync()
const both = db2.rows.get('c1').doc
assert.deepEqual([both.name, both.phone, both.invoices[0].amount, both.invoices[0].paid], ['Ramesh K', '9876543210', 1200, 300])
// An edit made offline, then sent twice, changes nothing the second time.
db2.net.loseAnswer = 1
x.change(editOp('c1', { business: 'Silk' }))
await x.sync(); await x.sync()
assert.equal(db2.rows.get('c1').doc.business, 'Silk')
// Editing someone who was deleted elsewhere does not bring them back.
y.change(clearOp(['c1'])); await y.sync()
x.change(editOp('c1', { name: 'Ghost' })); await x.sync()
assert.equal(db2.rows.size, 0)
assert.equal(x.customers().length, 0)

// Bills: never below what was paid, a payment cut short by a wrong bill comes back, dates stay in order.
const edit = (c, set, bill) => withEdit(c, { set, bill })
const part = withEvents(ramesh(), eventsOp('c1', [pay(400)]).events)
assert.equal(edit(part, {}, { id: 'I1', amount: 100 }).invoices[0].amount, 400)
const tooSmall = withEvents(ramesh(), eventsOp('c1', [pay(2000)]).events)
assert.equal(edit(tooSmall, {}, { id: 'I1', amount: 5000 }).invoices[0].paid, 2000)
const moved = edit({ ...ramesh(), invoices: [{ id: 'I1', amount: 1, paid: 0, issued_date: '2027-01-01', due_date: '2027-01-11', terms_days: 10 }] }, {}, { id: 'I1', due_date: '2026-12-20' }).invoices[0]
assert.deepEqual([moved.issued_date, moved.due_date, moved.terms_days], ['2026-12-20', '2026-12-20', 0])
assert.equal('phone' in edit({ ...ramesh(), phone: '98' }, { phone: '' }), false)

// Who counts as the same customer.
const shop = [{ ...ramesh(), phone: '+91 98765 43210' }]
assert.ok(findSame(shop, { name: 'X', business: 'Y', phone: '9876543210' }))
assert.ok(findSame(shop, { name: ' ramesh', business: 'CLOTH ', phone: '' }))
assert.ok(!findSame(shop, { name: 'Ramesh', business: 'Steel', phone: '' }))
assert.ok(!findSame([ramesh()], { name: 'A', business: 'B', phone: '' }))

// A promised day typed wrong is corrected on every phone, once, without touching anything else.
{
  const db = database()
  const a = phone(db.remote), b = phone(db.remote)
  const promise = { date: '2027-01-01', type: 'promise', invoice_id: 'I1', text: 'Will pay', promise_date: '2027-01-05' }
  a.change(addOp({ ...ramesh(), events: [promise] })) // imported events have no key
  await a.sync(); await b.sync()
  b.change(eventsOp('c1', [pay(100)]))
  await b.sync()
  db.net.loseAnswer = 1
  a.change(redateOp('c1', promise, '2027-01-08'))
  assert.equal(a.customers()[0].events[0].promise_date, '2027-01-08', 'shown at once')
  await a.sync(); await a.sync(); await b.sync()
  for (const p of [a, b]) {
    const [c] = p.customers()
    assert.deepEqual([c.events[0].promise_date, c.events.length, paid(c)], ['2027-01-08', 2, 100])
  }
  const [keyed] = eventsOp('c1', [promise]).events
  const two = { ...ramesh(), events: [{ ...keyed, key: 'other' }, keyed] }
  assert.deepEqual(withDate(two, { event: keyed, promise_date: '2027-01-09' }).events.map((e) => e.promise_date), ['2027-01-05', '2027-01-09'])
}

console.log('Online ledger checks passed.')

// A new bill for someone already in the shop: once, however often it is sent, and it can be taken back.
{
  const db = database()
  const a = phone(db.remote), b = phone(db.remote)
  const bill = (id, amount, due_date) => ({ id, amount, paid: 0, due_date })
  a.change(addOp(ramesh()))
  await a.sync(); await b.sync()
  db.net.loseAnswer = 1
  a.change(billOp('c1', bill('I2', 500, '2026-12-30')))
  b.change(billOp('c1', bill('I3', 300, '2027-01-09')))
  await a.sync(); await b.sync(); await a.sync()
  const now = a.customers()[0]
  assert.deepEqual(now.invoices.map((i) => i.id).sort(), ['I1', 'I2', 'I3'], 'both phones, once each')
  assert.equal(openInvoice(now).id, 'I2', 'the one due first is asked for first')

  // 1,600 rupees pay the first bill, then the next ones, and nothing is lost or counted twice.
  const parts = spread(now, [{ ...pay(1600), invoice_id: 'I2' }, { date: '2027-01-02', type: 'promise', invoice_id: 'I2', text: 'Rest', promise_date: '2027-01-08' }])
  assert.deepEqual(parts.map((e) => [e.type, e.invoice_id, e.amount]), [['payment', 'I2', 500], ['payment', 'I1', 1000], ['payment', 'I3', 100], ['promise', 'I3', undefined]])
  a.change(eventsOp('c1', parts))
  await a.sync(); await b.sync()
  assert.equal(b.customers()[0].invoices.reduce((s, i) => s + i.amount - i.paid, 0), 200)

  // A bill with a payment or any history on it stays.
  b.change(unbillOp('c1', 'I3'), unbillOp('c1', 'nothing'), billOp('c1', bill('I4', 50, '2027-02-01')), unbillOp('c1', 'I4'))
  await b.sync()
  assert.deepEqual(db.rows.get('c1').doc.invoices.map((i) => i.id).sort(), ['I1', 'I2', 'I3'])
}
// One bill, or a payment that fits, is saved exactly as it was told. More than everything owed stays on record.
assert.deepEqual(spread(ramesh(), [pay(400)]), [pay(400)])
assert.deepEqual(spread(ramesh(), [pay(5000)]), [pay(5000)])
{
  const two = { ...ramesh(), invoices: [...ramesh().invoices, { id: 'I2', amount: 500, paid: 0, due_date: '2027-02-01' }] }
  assert.deepEqual(spread(two, [pay(1700)]).map((e) => [e.invoice_id, e.amount]), [['I1', 1200], ['I2', 500]])
}
