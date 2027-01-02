// Payment behaviour score, worked out from events, with the reasons alongside.
// Transparent heuristic for a demo. Not a credit rating.
import { balance, openInvoice, rupees } from './advice.js'
import { t } from './i18n.js'

// The last approach that led to a payment, if nothing failed in between.
function strategyThatWorked(customer) {
  const events = customer.events
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].type !== 'payment') continue
    const payment = events[i]
    for (let j = i - 1; j >= 0; j--) {
      const e = events[j]
      if (e.invoice_id !== payment.invoice_id) continue
      if (e.type === 'broken_promise') break
      if (e.type === 'message' && e.strategy) return e.strategy
    }
  }
  return null
}

const daysBetween = (a, b) => Math.max(0, Math.round((new Date(a) - new Date(b)) / 86400000))

export function behaviourScore(customer, today) {
  const invoice = openInvoice(customer)
  const events = customer.events
  const missed = events.filter((e) => e.type === 'broken_promise').length
  const payments = events.filter((e) => e.type === 'payment').length
  const partials = events.filter((e) => e.type === 'payment' && e.amount && e.amount < (invoice?.amount ?? Infinity)).length
  const worked = strategyThatWorked(customer)
  const daysLate = invoice && invoice.due_date < today ? daysBetween(today, invoice.due_date) : 0
  const replies = events.filter((e) => e.type === 'reply').length
  // Trying to pay ≠ dishonest: a partial payment or a reply is a sign of goodwill.
  const goodwill = partials > 0 || replies > 0

  let score = 100
  const reasons = []

  if (missed > 0) {
    score -= Math.min(missed * 15, 45)
    reasons.push(t(missed === 1 ? '{n} missed promise' : '{n} missed promises', { n: missed }))
  }
  if (partials > 0) reasons.push(t(partials === 1 ? '{n} partial payment' : '{n} partial payments', { n: partials }))
  if (worked) {
    score += 10
    reasons.push(t('{what} accepted before', { what: t(worked) }))
  }
  if (daysLate > 0) {
    score -= Math.min(daysLate, 20)
    reasons.push(t(daysLate === 1 ? '{n} day overdue' : '{n} days overdue', { n: daysLate }))
  }
  if (payments > 0 && missed === 0) {
    score += 5
    reasons.push(t(payments === 1 ? '{n} payment on record, no misses' : '{n} payments on record, no misses', { n: payments }))
  }
  if (events.length === 0) reasons.push(t('No history yet'))
  if (invoice) reasons.push(t('Current balance: {amount}', { amount: rupees(customer.invoices.reduce((sum, i) => sum + balance(i), 0)) }))

  score = Math.max(0, Math.min(100, score))
  const band =
    score >= 75 ? { label: t('Reliable'), tone: 'good' } :
    score >= 50 ? { label: t('Watch'), tone: 'calm' } :
    score >= 25 ? { label: t('Needs attention'), tone: 'warn' } :
                  { label: t('At risk'), tone: 'bad' }

  // Escalate when commitments keep failing and there is no sign of goodwill.
  const escalate = missed >= 3 && !goodwill && !worked
  const note = goodwill
    ? t('Has shown willingness to pay (partial payment or reply on record).')
    : missed > 0
      ? t('Repeated missed dates with no partial payment or reply yet.')
      : null

  return { score, band, reasons, escalate, note, missed, partials, worked }
}
