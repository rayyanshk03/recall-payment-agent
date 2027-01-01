// Customers from outside the app: a CSV file, or the phone's own contacts.

// Shops write dates many ways. Day comes first here, as it does in India.
import { t } from './i18n.js'
export function readDate(text) {
  const t = String(text ?? '').trim()
  let parts = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)?.slice(1)
  if (!parts) {
    const day = t.match(/^(\d{1,2})[-/. ](\d{1,2}|[a-z]{3,9})[-/. ](\d{4}|\d{2})$/i)
    if (!day) return ''
    const month = /\d/.test(day[2]) ? day[2] : 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(day[2].slice(0, 3).toLowerCase()) / 3 + 1
    parts = [day[3].length === 2 ? '20' + day[3] : day[3], month, day[1]]
  }
  const [y, m, d] = parts.map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  // 31/02 would quietly become March: refuse it instead.
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : ''
}

// Minimal, dependency-free CSV parse. Handles quoted fields with commas and "".
function parseCsv(text) {
  const rows = []
  let row = [], cell = '', inQuotes = false
  const push = () => { row.push(cell); cell = '' }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') inQuotes = false
      else cell += ch
    } else {
      if (ch === '"') inQuotes = true
      else if (ch === ',') push()
      else if (ch === '\n') { push(); rows.push(row); row = [] }
      else if (ch !== '\r') cell += ch
    }
  }
  if (cell || row.length) { push(); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim()))
}

export const tidyPhone = (phone) => String(phone ?? '').replace(/[^\d+]/g, '').slice(0, 16)

// The number as WhatsApp wants it, with India's code added when none is given.
export function whatsapp(phone) {
  const n = String(phone ?? '').replace(/\D/g, '').replace(/^0+/, '')
  return n.length === 10 ? '91' + n : n
}

// Returns the good rows, and says what is wrong with each of the others.
export function readRows(text) {
  const rows = parseCsv(text.replace(/^\uFEFF/, '')) // Excel puts an invisible mark first
  if (!rows.length) return { rows: [], problems: [], missing: [] }
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, ''))
  const at = (names) => names.map((n) => header.indexOf(n)).find((i) => i >= 0) ?? -1
  const name = at(['name', 'customer', 'customer_name', 'party', 'party_name'])
  const business = at(['business', 'business_name', 'shop', 'shop_name'])
  const phone = at(['phone', 'phone_number', 'mobile', 'mobile_number', 'mobile_no', 'whatsapp', 'whatsapp_number'])
  const amount = at(['amount', 'amount_due', 'balance', 'outstanding', 'due_amount'])
  const due = at(['due_date', 'due', 'date'])
  const missing = [[name, 'name'], [amount, 'amount'], [due, 'due_date']].filter(([i]) => i < 0).map(([, n]) => n)
  if (missing.length) return { rows: [], problems: [], missing }
  const good = [], problems = []
  rows.slice(1).forEach((r, i) => {
    const cell = (at) => (at >= 0 ? r[at] ?? '' : '').trim()
    const row = {
      name: cell(name).slice(0, 80),
      business: (cell(business) || cell(name)).slice(0, 120),
      phone: tidyPhone(cell(phone)),
      amount: Number(cell(amount).replace(/rs\.?|inr|[₹,\s]/gi, '')),
      dueDate: readDate(cell(due)),
    }
    const wrong = !row.name ? t('no name') : !(row.amount > 0) ? t('no amount') : !row.dueDate ? t('date "{date}" not understood', { date: cell(due) }) : ''
    if (wrong) problems.push({ line: i + 2, name: row.name, wrong })
    else good.push(row)
  })
  return { rows: good, problems, missing }
}

// Only some phones offer this, mostly Android with Chrome. The phone shows its own list,
// and the page receives only the people the owner ticks.
export const canPickContacts = () => typeof navigator !== 'undefined' && 'contacts' in navigator && 'select' in navigator.contacts

export function tidyContacts(picked) {
  return picked.map((c) => {
    const phones = (c.tel ?? []).map(tidyPhone).filter((p, i, all) => p.length >= 10 && all.findIndex((x) => x.slice(-10) === p.slice(-10)) === i)
    return { name: (c.name?.find((n) => n.trim()) ?? '').trim().slice(0, 80), phones }
  }).filter((c) => c.name || c.phones.length)
}

export const pickContacts = async () => tidyContacts((await navigator.contacts.select(['name', 'tel'], { multiple: true })) ?? [])
