// The owner's ledger, kept online with a copy in this browser.
// A change shows at once, waits in `ops`, and leaves that list only when the database has it.

const key = () => crypto.randomUUID()

// Every event carries a key, so sending the same payment twice counts it once.
export const addOp = (customer) => ({ key: key(), type: 'add', customer })
export const eventsOp = (id, events) => ({ key: key(), type: 'events', id, events: events.map((e) => ({ ...e, key: e.key ?? key() })) })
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

export function apply(list, op) {
  if (op.type === 'add') return list.some((c) => c.id === op.customer.id) ? list : [...list, op.customer]
  if (op.type === 'events') return list.map((c) => (c.id === op.id ? withEvents(c, op.events) : c))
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
    const next = withEvents(row.doc, op.events)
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
