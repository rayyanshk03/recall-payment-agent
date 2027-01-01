// One email or reply in, suggested changes out. Nothing here saves anything: the owner ticks what is right.
import { readByRules } from './whatsapp.js'
import { t } from './i18n.js'

export const LONGEST = 5000
const HEADER = /^\s*\*?(from|date|sent|to|cc|subject|reply-to)\s*:\*?\s*(.*)$/i
const FORWARDED = /^\s*-{2,}\s*forwarded message\s*-{2,}\s*$/im
const OLDER = /^[ \t]*(?:On [^\n]{5,200}(?:\n[^\n]{0,120})?wrote:|-{2,}\s*original message\s*-{2,})[ \t]*$/im

// Keeps what the customer wrote: no headers, and none of the older emails quoted under it.
export function ownWords(raw) {
  const all = raw.replace(/\r\n?/g, '\n')
  const text = all.split(FORWARDED).at(-1)
  const lines = text.split('\n')
  let start = 0
  while (start < lines.length && (!lines[start].trim() || HEADER.test(lines[start]))) start++
  const body = lines.slice(start).join('\n')
  const older = body.search(OLDER)
  const kept = (older > 0 ? body.slice(0, older) : body).split('\n').filter((l) => !/^\s*>/.test(l)).join('\n').trim()
  return kept || all.trim()
}

// The day in the email's own header, when it came along with the paste.
export function sentOn(raw, today) {
  const line = raw.split(FORWARDED).at(-1).split('\n').slice(0, 12).map((l) => l.match(HEADER)).find((m) => m && /^(date|sent)$/i.test(m[1]))
  if (!line || /\d[/.]\d/.test(line[2])) return null // 01/02 could be either month
  const time = new Date(line[2].replace(/\bat\b/i, ' ').replace(/\(.*\)/, ''))
  if (Number.isNaN(time.getTime())) return null
  const day = time.toLocaleDateString('en-CA')
  return day <= today && day > '2000' ? day : null
}

const PHONE = /(?<![\d,.])(?:\+?91[\s-]{0,2}|0)?[6-9](?:\d{9}|\d{4}[\s-]\d{5}|\d{2}[\s-]\d{3}[\s-]\d{4}|\d{3}[\s-]\d{3}[\s-]\d{3})(?!\d)/g
// Phone and account numbers never go to the AI or the memory.
export const hideNumbers = (text) => text.replace(PHONE, '[number]').replace(/\d{9,}/g, '[number]')

const last10 = (phone) => String(phone ?? '').replace(/\D/g, '').slice(-10)
const sentences = (text) => text.split(/\n+|(?<=[.!?।])\s+/).map((s) => s.trim()).filter(Boolean)

// A number that is not the saved one. `sure` when they say it is new, or none is saved.
export function newPhone(text, saved) {
  for (const said of sentences(text))
    for (const [found] of said.matchAll(PHONE))
      if (last10(found) !== last10(saved)) return { value: last10(found), sure: !saved || /\b(new|changed?|nay[aie]|badal\w*|updated?)\b/i.test(said) }
  return null
}

export const byRules = (text, written) => ({
  events: readByRules(sentences(text).map((s) => ({ date: written, sender: 'customer', text: s.slice(0, 450) }))).map(({ line, ...e }) => e),
  details: {},
})

// Two promises on one day are the same only when they name the same day to pay.
export const savedBefore = (customer, event) => customer.events.some((e) =>
  e.type === event.type && e.date === event.date && (event.type === 'payment' ? e.amount === event.amount : event.type === 'promise' ? e.promise_date === event.promise_date : e.text === event.text))

// One promise per email: the first day is the one to watch, and the words keep the rest.
function onePromise(events) {
  const made = events.filter((e) => e.type === 'promise')
  if (made.length < 2) return events
  const first = [...made].sort((a, b) => (a.promise_date ?? '9').localeCompare(b.promise_date ?? '9'))[0]
  const words = [...new Set(made.map((e) => e.text))].join(' / ')
  return [...events.filter((e) => e.type !== 'promise'), { ...first, text: words.slice(0, 450) }]
}

// A payment goes before the promise for the rest, or the promise would look paid already.
const ORDER = ['payment', 'reply', 'promise']
const LABELS = { phone: t('New number'), name: t('New name'), business: t('New shop name') }

// Rows for the owner to tick. A payment starts unticked: writing "paid" is not the same as paying.
export function suggest({ events, details }, { customer, text, saved = () => false }) {
  const changes = { ...details }
  const phone = newPhone(text, customer.phone)
  const rows = onePromise(events)
    .filter((e) => !saved(e))
    .sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type))
    .map((event) => ({ kind: event.type, text: event.text, event, value: event.promise_date ?? event.amount ?? '', on: event.type !== 'payment' }))
  for (const key of ['name', 'business']) {
    if (changes[key] && changes[key].toLowerCase() !== (customer[key] ?? '').toLowerCase()) rows.push({ kind: key, text: t('Now: {value}', { value: customer[key] }), value: changes[key], on: true })
  }
  if (phone) rows.push({ kind: 'phone', text: customer.phone ? t('Now: {value}', { value: customer.phone }) : t('None saved yet'), value: phone.value, on: phone.sure })
  return rows.map((r) => ({ ...r, label: LABELS[r.kind] }))
}

// The ticked rows, as events to record and details to change.
export function accepted(rows, { invoiceId, movedFrom }) {
  const on = rows.filter((r) => r.on)
  return {
    events: on.filter((r) => r.event).map(({ event, kind, value }) => ({
      ...event,
      invoice_id: invoiceId,
      ...(kind === 'payment' && { amount: Number(value) }),
      ...(kind === 'promise' && { promise_date: value, ...(movedFrom && movedFrom !== value && { moved_from: movedFrom }) }),
    })),
    set: Object.fromEntries(on.filter((r) => !r.event).map((r) => [r.kind, String(r.value).trim()])),
  }
}
