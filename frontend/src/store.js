import { useEffect, useState } from 'react'
import data from '../../backend/data/sample_data.json'
import { balance, openInvoice } from './advice.js'
import { account, canSignIn } from './auth.js'

// Two ledgers: the demo shop, frozen on the day its story ends, and the owner's own, on today's date.
const read = (key) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key, value) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage unavailable: keep changes in memory only */
  }
}

export const ledger = read('recall-ledger') === 'mine' ? 'mine' : 'demo'
// The owner's own shop opens only after sign-in, and only once it has a name.
export const locked = ledger === 'mine' && canSignIn && !account?.shopName
export const shop = ledger === 'mine' ? { name: account?.shopName || 'My shop' } : data.shop
export const today = ledger === 'mine' ? new Date().toLocaleDateString('en-CA') : data.today
// Each account has its own ledger in this browser.
const OLD_KEY = 'recall-customers-mine' // from before there were accounts
const KEY = ledger === 'demo' ? 'recall-customers-v4' : account ? `${OLD_KEY}-${account.id}` : OLD_KEY
const START = ledger === 'mine' ? [] : data.customers

// Everything reads the ledger once at start-up, so switching reloads the page.
export function switchLedger(next) {
  if (next === ledger) return
  write('recall-ledger', next)
  window.location.hash = '#desk'
  window.location.reload()
}

const shortId = () => crypto.randomUUID().slice(0, 8)

// What Recall learns about the shop and about the person writing is kept apart by these ids.
// The demo shop is the same for everyone; a writer never is.
const keptId = (key, prefix) => {
  const id = read(key) ?? prefix + crypto.randomUUID().slice(0, 18)
  write(key, id)
  return id
}
const WRITER = `recall-writer-${ledger}`
const EDITS = `recall-edits-${ledger}${account ? `-${account.id}` : ''}`
export const shopId = ledger === 'demo' ? 'demo-mauli-laxmi-road' : keptId('recall-shop', 'shop-')
let writer = keptId(WRITER, 'writer-')
export const writerId = () => writer
// Sent with every request for advice, so drafts use what this shop and this writer have taught it.
export const fromShop = () => ({ shop: shopId, writer, shop_name: ledger === 'demo' || account ? shop.name : '' })

// Messages the owner changed before sending. Hindsight learns from them; this copy is for the screen.
export function useEdits() {
  const [edits, setEdits] = useState(() => {
    try {
      return JSON.parse(read(EDITS)) ?? []
    } catch {
      return []
    }
  })
  useEffect(() => write(EDITS, JSON.stringify(edits)), [edits])
  const forget = () => {
    setEdits([])
    writer = 'writer-' + crypto.randomUUID().slice(0, 18) // a new id leaves the old edits behind
    write(WRITER, writer)
  }
  return { edits, addEdit: (edit) => setEdits((list) => [...list, edit].slice(-20)), forget }
}

export function newCustomer({ name, business, phone, amount, dueDate }) {
  const issued = dueDate < today ? dueDate : today
  const invoice = { id: 'INV-' + shortId().slice(0, 5).toUpperCase(), amount, due_date: dueDate, issued_date: issued, terms_days: daysLate(dueDate) * -1 + daysLate(issued), paid: 0, status: 'unpaid' }
  return { id: 'c' + shortId(), name, business, ...(phone && { phone }), invoices: [invoice], events: [] }
}

// Changes are kept in this browser; only the history goes to Hindsight.
export function useCustomers() {
  const [customers, setCustomers] = useState(() => {
    try {
      return JSON.parse(read(KEY)) ?? START
    } catch {
      return START
    }
  })
  useEffect(() => write(KEY, JSON.stringify(customers)), [customers])

  // A payment also reduces what is still owed on that bill.
  const addEvent = (id, event) =>
    setCustomers((list) =>
      list.map((c) =>
        c.id !== id
          ? c
          : {
              ...c,
              events: [...c.events, event],
              invoices: c.invoices.map((i) =>
                i.id === event.invoice_id ? { ...i, paid: Math.min(i.amount, i.paid + (event.amount || 0)) } : i,
              ),
            },
      ),
    )

  // Adds a customer, or replaces the one with the same id.
  const saveCustomer = (customer) =>
    setCustomers((list) => (list.some((c) => c.id === customer.id) ? list.map((c) => (c.id === customer.id ? customer : c)) : [...list, customer]))

  const reset = () => setCustomers(START)

  // Customers typed in before accounts existed. They move only when the owner says they are theirs.
  const [older, setOlder] = useState(() => {
    try {
      return account ? (JSON.parse(read(OLD_KEY)) ?? []) : []
    } catch {
      return []
    }
  })
  const claimOlder = () => {
    setCustomers((list) => [...list, ...older.filter((o) => !list.some((c) => c.id === o.id))])
    write(OLD_KEY, '[]')
    setOlder([])
  }

  return { customers, addEvent, saveCustomer, reset, older, claimOlder }
}

export const owed = (c) => c.invoices.reduce((sum, i) => sum + balance(i), 0)
export const missedCount = (c) => c.events.filter((e) => e.type === 'broken_promise').length
export const isOverdue = (c) => openInvoice(c)?.due_date < today
export const daysLate = (date) => Math.round((new Date(today) - new Date(date)) / 86400000)

export function exportCsv(customers) {
  const quote = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`
  const rows = [['Customer', 'Business', 'Amount due', 'Due date', 'Missed promises']]
  for (const c of customers) rows.push([c.name, c.business, owed(c), openInvoice(c)?.due_date ?? '', missedCount(c)])
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(quote).join(',')).join('\n')], { type: 'text/csv' }))
  link.download = 'recall-unpaid-bills.csv'
  link.click()
  URL.revokeObjectURL(link.href)
}
