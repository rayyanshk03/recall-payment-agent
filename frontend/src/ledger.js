import { balance, openBills, rupees } from './advice.js'

// The owner's ledger, kept online with a copy in this browser.
// A change shows at once, waits in `ops`, and leaves that list only when the database has it.

const key = () => crypto.randomUUID()

// Every event carries a key, so sending the same payment twice counts it once.
export const addOp = (customer) => ({ key: key(), type: 'add', customer })
export const eventsOp = (id, events) => ({ key: key(), type: 'events', id, events: events.map((e) => ({ ...e, key: e.key ?? key() })) })
export const editOp = (id, set, bill) => ({ key: key(), type: 'edit', id, set, bill })
// Corrects the day of one saved promise. Older events have no key, so what they say identifies them.
export const redateOp = (id, event, promise_date) => ({ key: key(), type: 'redate', id, event, promise_date })
// A new sale on credit to someone already in the ledger, and taking it back.
export const billOp = (id, bill) => ({ key: key(), type: 'bill', id, bill })
export const unbillOp = (id, billId) => ({ key: key(), type: 'unbill', id, billId })
export const clearOp = (ids) => ({ key: key(), type: 'clear', ids })

// Adds events, oldest first. A payment also comes off its bill.
export function withEvents(customer, events) {
  const seen = new Set(customer.events.map((e) => e.key).filter(Boolean))
  const fresh = events.filter((e) => !seen.has(e.key))
  if (!fresh.length) return customer
  const paid = (bill) => fresh.reduce((sum, e) => sum + (e.type === 'payment' && e.invoice_id === bill.id ? e.amount || 0 : 0), 0)
  return {
    ...customer,
    events: [...customer.events, ...fresh].sort((a, b) => a.date.localeCompare(b.date)),
    invoices: customer.invoices.map((i) => (paid(i) ? { ...i, paid: Math.min(i.amount, i.paid + paid(i)) } : i)),
  }
}

const withBill = (customer, bill) =>
  customer.invoices.some((i) => i.id === bill.id) ? customer : { ...customer, invoices: [...customer.invoices, bill] }
// Only a bill nothing has happened on yet can be taken back.
const withoutBill = (customer, billId) => {
  const bill = customer.invoices.find((i) => i.id === billId)
  if (!bill || bill.paid || customer.events.some((e) => e.invoice_id === billId)) return customer
  return { ...customer, invoices: customer.invoices.filter((i) => i !== bill) }
}

// One payment can cover several bills: its own first, then the one due soonest. Each part is saved on the bill it pays.
// What is more than everything owed stays on the first. A promise made with the payment is about what is still unpaid.
export function spread(customer, events) {
  let now = customer
  const out = []
  for (const event of events) {
    const open = openBills(now)
    const own = now.invoices.find((i) => i.id === event.invoice_id)
    let parts = [event]
    if (event.type === 'payment' && own && event.amount > balance(own)) {
      let left = event.amount - balance(own)
      const rest = []
      for (const bill of open) {
        if (bill === own || left <= 0) continue
        const amount = Math.min(left, balance(bill))
        left -= amount
        rest.push({ ...event, invoice_id: bill.id, amount })
      }
      const first = event.amount - rest.reduce((sum, e) => sum + e.amount, 0)
      if (rest.length) parts = [...(first > 0 ? [{ ...event, amount: first }] : []), ...rest]
        .map((e) => ({ ...e, text: `${event.text.slice(0, 430)} (${rupees(e.amount)} of ${rupees(event.amount)} went to this bill)` }))
    } else if (event.type === 'promise' && own && balance(own) <= 0 && open.length) parts = [{ ...event, invoice_id: open[0].id }]
    now = withEvents(now, parts)
    out.push(...parts)
  }
  return out
}

const DAY = 86400000
// Changes only what the owner changed, so an edit never undoes what another phone did.
export function withEdit(customer, { set, bill }) {
  const next = { ...customer, ...set }
  if (!next.phone) delete next.phone
  if (bill) next.invoices = customer.invoices.map((i) => {
    if (i.id !== bill.id) return i
    const due = bill.due_date ?? i.due_date
    const issued = i.issued_date && i.issued_date < due ? i.issued_date : due
    // A bill is never smaller than what was paid. A bill typed too small may have cut a payment short: count it in full.
    const received = customer.events.reduce((sum, e) => sum + (e.type === 'payment' && e.invoice_id === i.id ? e.amount || 0 : 0), 0)
    const amount = Math.max(bill.amount ?? i.amount, i.paid)
    return {
      ...i,
      amount,
      paid: bill.amount == null ? i.paid : Math.min(amount, Math.max(i.paid, received)),
      ...(bill.due_date && { due_date: due, issued_date: issued, terms_days: Math.round((Date.parse(due) - Date.parse(issued)) / DAY) }),
    }
  })
  return JSON.stringify(next) === JSON.stringify(customer) ? customer : next
}

const isEvent = (e, want) =>
  want.key ? e.key === want.key : ['date', 'type', 'invoice_id', 'text', 'promise_date'].every((k) => e[k] === want[k])
export function withDate(customer, { event, promise_date }) {
  const at = customer.events.findIndex((e) => isEvent(e, event))
  if (at < 0 || customer.events[at].promise_date === promise_date) return customer
  return { ...customer, events: customer.events.map((e, i) => (i === at ? { ...e, promise_date } : e)) }
}

const digits = (phone) => (phone ?? '').replace(/\D/g, '').slice(-10)
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
// The same phone number, or the same person at the same business.
export const findSame = (list, { name, business, phone }) =>
  list.find((c) => (digits(phone).length === 10 && digits(c.phone) === digits(phone)) || (same(c.name, name) && same(c.business, business)))

const changed = (customer, op) =>
  op.type === 'bill' ? withBill(customer, op.bill) : op.type === 'unbill' ? withoutBill(customer, op.billId)
    : op.type === 'edit' ? withEdit(customer, op) : op.type === 'redate' ? withDate(customer, op) : withEvents(customer, op.events)

export function apply(list, op) {
  if (op.type === 'add') return list.some((c) => c.id === op.customer.id) ? list : [...list, op.customer]
  if (op.type !== 'clear') return list.map((c) => (c.id === op.id ? changed(c, op) : c))
  return list.filter((c) => !op.ids.includes(c.id))
}

export const replay = (list, ops) => ops.reduce(apply, list)

// Sends one change. Safe to repeat: a lost answer never adds anything twice.
export async function push(remote, op) {
  if (op.type === 'add') return remote.add(op.customer)
  if (op.type === 'clear') return remote.remove(op.ids)
  for (let tries = 0; tries < 6; tries++) {
    const row = await remote.get(op.id)
    if (!row) return // removed on another device
    const next = changed(row.doc, op)
    if (next === row.doc || (await remote.swap(op.id, row.version, next))) return
    // Another device changed this customer in between: read it again and add to that.
  }
  throw new Error('This customer keeps changing elsewhere')
}

// `box` is the copy in this browser: { list, ops }. `alone` keeps two tabs from sending the same change.
export function createLedger({ box, remote, alone = (run) => run() }) {
  const listeners = new Set()
  let failed = false
  let running = null
  let again = false
  const tell = () => listeners.forEach((f) => f())

  const send = () =>
    alone(async () => {
      for (let op; (op = box.read().ops[0]); ) {
        await push(remote, op)
        // Read again: the owner may have added more while this one was travelling.
        const now = box.read()
        box.write({ list: apply(now.list, op), ops: now.ops.filter((o) => o.key !== op.key) })
      }
      const list = await remote.all()
      box.write({ list, ops: box.read().ops })
    })

  const sync = () => {
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      do {
        again = false
        await send()
      } while (again || box.read().ops.length)
      failed = false
    })()
      .catch(() => { failed = true })
      .then(() => { running = null; tell(); return !failed })
    tell()
    return running
  }

  return {
    customers: () => replay(box.read().list, box.read().ops),
    waiting: () => box.read().ops.length,
    failed: () => failed,
    change: (...ops) => {
      const now = box.read()
      box.write({ ...now, ops: [...now.ops, ...ops] })
      tell()
      sync()
    },
    sync,
    tell,
    subscribe: (f) => { listeners.add(f); return () => listeners.delete(f) },
  }
}
