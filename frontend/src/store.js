import { useEffect, useState } from 'react'
import data from '../../backend/data/sample_data.json'
import { balance, openBills, openInvoice } from './advice.js'
import { account, canSignIn, remote } from './auth.js'
import { addOp, apply, billOp, clearOp, createLedger, editOp, eventsOp, redateOp, unbillOp } from './ledger.js'
import { t } from './i18n.js'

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
// Without an account the ledger stays in this browser.
const OLD_KEY = 'recall-customers-mine' // from before there were accounts
const KEY = ledger === 'demo' ? 'recall-customers-v4' : OLD_KEY
const START = ledger === 'mine' ? [] : data.customers

// Everything reads the ledger once at start-up, so switching reloads the page.
export function switchLedger(next, page = '#desk') {
  window.location.hash = page
  if (next === ledger) return
  write('recall-ledger', next)
  window.location.reload()
}

const parse = (text) => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// With an account it lives in the database. This browser keeps a copy, and the changes still waiting to go up.
const BOX = `recall-shop-${account?.id}`
let unsaved = null // used only when this browser refuses to store anything
const box = {
  read: () => unsaved ?? parse(read(BOX)) ?? { list: [], ops: [] },
  write: (next) => {
    const text = JSON.stringify(next)
    write(BOX, text)
    unsaved = read(BOX) === text ? null : next
  },
}
const alone = (run) => (navigator.locks ? navigator.locks.request(BOX, run) : run())
const online = account && ledger === 'mine' ? createLedger({ box, remote, alone }) : null
// True when this browser has no copy and the database could not be reached. Never shown as an empty shop.
export let unreachable = false

if (online && !locked) {
  const known = read(BOX) !== null
  // Customers from before the database, saved in this browser under this account.
  const early = `${OLD_KEY}-${account.id}`
  const list = known ? [] : (parse(read(early)) ?? [])
  if (list.length) box.write({ list: [], ops: list.map(addOp) })
  if (box.read().list.length || list.length) online.sync()
  else {
    const root = document.getElementById('root')
    if (root) root.innerHTML = '<section class="door" role="status"><h2>' + t('Opening your shop…') + '</h2></section>'
    if (!(await online.sync()) && !known) unreachable = true
  }
  if (read(BOX) !== null) localStorage.removeItem(early)

  const again = () => document.visibilityState === 'visible' && online.sync()
  window.addEventListener('online', again)
  document.addEventListener('visibilitychange', again)
  window.addEventListener('storage', (e) => e.key === BOX && online.tell())
  setInterval(() => online.waiting() && again(), 20000)
}

// How many changes are not online yet, and whether the last try failed.
const progress = () => (online ? { left: online.waiting(), failed: online.failed() } : { left: 0, failed: false })

// Signing out leaves no customers behind in this browser, unless something has not been saved online yet.
export async function closeShop() {
  if (!online || locked) return true
  const saved = await online.sync()
  const left = online.waiting()
  if (left && !window.confirm(t(left === 1 ? '{n} change is not saved online yet. It stays in this browser until you sign in again here. Sign out now?' : '{n} changes are not saved online yet. They stay in this browser until you sign in again here. Sign out now?', { n: left }))) return false
  if (saved && !left) localStorage.removeItem(BOX)
  return true
}

const shortId = () => crypto.randomUUID().slice(0, 8)

// What Recall learns about the shop and about the person writing is kept apart by these ids.
// The demo shop is the same for everyone; a writer never is.
// An account brings its own ids, so a second phone uses what the first one taught.
const keptId = (key, prefix) => {
  const id = read(key) ?? prefix + (account?.id ?? crypto.randomUUID().slice(0, 18))
  write(key, id)
  return id
}
const WRITER = `recall-writer-${ledger}${account ? `-${account.id}` : ''}`
const EDITS = `recall-edits-${ledger}${account ? `-${account.id}` : ''}`
export const shopId = ledger === 'demo' ? 'demo-mauli-laxmi-road' : account ? `shop-${account.id}` : keptId('recall-shop', 'shop-')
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

export function newBill({ amount, dueDate, item }) {
  const issued = dueDate < today ? dueDate : today
  return { id: 'INV-' + shortId().slice(0, 5).toUpperCase(), amount, due_date: dueDate, issued_date: issued, terms_days: daysLate(dueDate) * -1 + daysLate(issued), paid: 0, status: 'unpaid', ...(item && { item }) }
}

export function newCustomer({ name, business, phone, ...bill }) {
  return { id: 'c' + shortId(), name, business, ...(phone && { phone }), invoices: [newBill(bill)], events: [] }
}

// One way to change the ledger, wherever it is kept.
export function useCustomers() {
  const [customers, setCustomers] = useState(() => (online ? online.customers() : (parse(read(KEY)) ?? START)))
  const [saving, setSaving] = useState(progress)
  useEffect(() => {
    if (!online) return write(KEY, JSON.stringify(customers))
  }, [customers])
  useEffect(() => online?.subscribe(() => {
    const next = online.customers()
    setCustomers((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
    setSaving(progress())
  }), [])

  const change = (...ops) => (online ? online.change(...ops) : setCustomers((list) => ops.reduce(apply, list)))

  const addEvents = (id, events) => change(eventsOp(id, events))
  const addBill = (id, bill) => change(billOp(id, bill))
  const removeBill = (id, billId) => change(unbillOp(id, billId))

  // Adds a customer. For one already in the ledger, only what is new is added.
  const saveCustomer = (customer) => {
    const old = customers.find((c) => c.id === customer.id)
    change(old ? eventsOp(old.id, customer.events.filter((e) => !old.events.includes(e))) : addOp(customer))
  }

  const editCustomer = (id, set, bill) => change(editOp(id, set, bill))
  const redate = (id, event, day) => change(redateOp(id, event, day))
  const removeCustomer = (id) => change(clearOp([id]))

  const reset = () => (ledger === 'demo' ? setCustomers(START) : change(clearOp(customers.map((c) => c.id))))

  // Customers typed in before accounts existed. They move only when the owner says they are theirs.
  const [older, setOlder] = useState(() => (account ? (parse(read(OLD_KEY)) ?? []) : []))
  const claimOlder = () => {
    change(...older.map(addOp))
    write(OLD_KEY, '[]')
    setOlder([])
  }

  return { customers, addEvents, addBill, removeBill, saveCustomer, editCustomer, redate, removeCustomer, reset, older, claimOlder, saving }
}

export const owed = (c) => c.invoices.reduce((sum, i) => sum + balance(i), 0)
export const missedCount = (c) => c.events.filter((e) => e.type === 'broken_promise').length
export const overdueBills = (c) => openBills(c).filter((i) => i.due_date < today)
export const overdue = (c) => overdueBills(c).reduce((sum, i) => sum + balance(i), 0)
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
