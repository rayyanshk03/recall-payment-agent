// Run: node src/ledger.test.mjs
import assert from 'node:assert/strict'
import { addOp, clearOp, createLedger, eventsOp, withEvents } from './ledger.js'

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

console.log('Online ledger checks passed.')
