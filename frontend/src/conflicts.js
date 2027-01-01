// Memory Conflict Detection — catches contradictions, duplicates and
// suspicious data before the agent blindly trusts everything it stores.
//
// Each detector returns an array of { type, severity, title, detail, events }.
// severity: 'warning' (ask human to verify) or 'info' (flag for awareness).

import { balance, formatDate, rupees } from './advice.js'
import { t } from './i18n.js'

// ── 1. Conflicting promise dates ─────────────────────────────────────
// Two or more open promises on the same invoice with different dates.
function conflictingPromises(customer) {
  const promises = customer.events.filter((e) => e.type === 'promise' && e.promise_date)
  const byInvoice = {}
  for (const p of promises) {
    ;(byInvoice[p.invoice_id] ??= []).push(p)
  }

  const conflicts = []
  for (const [inv, list] of Object.entries(byInvoice)) {
    if (list.length < 2) continue
    // Compare consecutive promises — later one overrides earlier, but flag it
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1]
      const curr = list[i]
      if (prev.promise_date !== curr.promise_date && !curr.moved_from) { // the owner already confirmed a moved one
        conflicts.push({
          type: 'conflicting_promise',
          severity: 'warning',
          title: t('Promise date changed on {bill}', { bill: inv }),
          detail: t('{name} first promised {a}, then changed to {b}. Verify which commitment is current.', { name: customer.name, a: fmtDate(prev.promise_date), b: fmtDate(curr.promise_date) }),
          events: [prev, curr],
        })
      }
    }
  }
  return conflicts
}

// ── 2. Duplicate payment events ──────────────────────────────────────
// Same invoice, same amount, same day — likely entered twice.
function duplicatePayments(customer) {
  const payments = customer.events.filter((e) => e.type === 'payment' && e.amount)
  const seen = new Map()
  const conflicts = []

  for (const p of payments) {
    const key = `${p.invoice_id}|${p.amount}|${p.date}`
    if (seen.has(key)) {
      conflicts.push({
        type: 'duplicate_payment',
        severity: 'warning',
        title: t('Possible duplicate payment on {bill}', { bill: p.invoice_id }),
        detail: t('{amount} recorded twice on {date}. If this was a single payment, remove the duplicate.', { amount: rupees(p.amount), date: fmtDate(p.date) }),
        events: [seen.get(key), p],
      })
    } else {
      seen.set(key, p)
    }
  }
  return conflicts
}

// ── 3. Overpayment / incorrect balance ───────────────────────────────
// Total payments on an invoice exceed the invoice amount.
function balanceErrors(customer) {
  const conflicts = []
  for (const inv of customer.invoices) {
    const totalPaid = customer.events
      .filter((e) => e.type === 'payment' && e.invoice_id === inv.id)
      .reduce((sum, e) => sum + (e.amount || 0), 0)

    if (totalPaid > inv.amount) {
      conflicts.push({
        type: 'overpayment',
        severity: 'warning',
        title: t('Overpayment on {bill}', { bill: inv.id }),
        detail: t('Invoice is {amount} but total payments add up to {total}. Check for duplicate entries or incorrect amounts.', { amount: rupees(inv.amount), total: rupees(totalPaid) }),
        events: customer.events.filter((e) => e.type === 'payment' && e.invoice_id === inv.id),
      })
    }
  }
  return conflicts
}

// ── 4. Changed payment dates ─────────────────────────────────────────
// A promise was recorded, then a payment on the same invoice came on a
// very different date (>7 days off). The timeline may not match what
// was agreed.
function changedPaymentDates(customer) {
  const conflicts = []
  for (const inv of customer.invoices) {
    const promise = [...customer.events].reverse().find(
      (e) => e.type === 'promise' && e.invoice_id === inv.id && e.promise_date
    )
    if (!promise) continue

    const payments = customer.events.filter(
      (e) => e.type === 'payment' && e.invoice_id === inv.id && e.date
    )
    for (const pay of payments) {
      const diff = daysBetween(promise.promise_date, pay.date)
      if (Math.abs(diff) > 7) {
        conflicts.push({
          type: 'date_mismatch',
          severity: 'info',
          title: t('Payment date differs from promise on {bill}', { bill: inv.id }),
          detail: t(diff > 0 ? 'Promised {a} but payment came {b} ({n} days late). Timeline may need updating.' : 'Promised {a} but payment came {b} ({n} days early). Timeline may need updating.', { a: fmtDate(promise.promise_date), b: fmtDate(pay.date), n: Math.abs(diff) }),
          events: [promise, pay],
        })
      }
    }
  }
  return conflicts
}

// ── 5. Reversed / negative transactions ──────────────────────────────
// A payment with a negative amount or a note containing "reverse",
// "refund", "cancel".
function reversedTransactions(customer) {
  const REVERSE_WORDS = /\b(reverse|refund|cancel|chargeback|returned)\b/i
  return customer.events
    .filter(
      (e) =>
        e.type === 'payment' &&
        ((e.amount != null && e.amount < 0) || REVERSE_WORDS.test(e.text || '')),
    )
    .map((e) => ({
      type: 'reversed',
      severity: 'warning',
      title: t('Possible reversed transaction on {bill}', { bill: e.invoice_id }),
      detail: e.amount < 0
        ? t('Negative amount {amount} recorded on {date}. Verify the invoice balance is correct.', { amount: rupees(e.amount), date: fmtDate(e.date) })
        : t('Payment note mentions a reversal: "{note}". Confirm the net amount is accurate.', { note: (e.text || '').slice(0, 80) }),
      events: [e],
    }))
}

// ── 6. Unverified promises ───────────────────────────────────────────
// A promise with no follow-up event within 2 days of the promise_date.
// The agent should not trust it without verification.
function unverifiedPromises(customer, today) {
  const conflicts = []
  const promises = customer.events.filter(
    (e) => e.type === 'promise' && e.promise_date,
  )

  for (const p of promises) {
    // Check if there's any follow-up event (payment, broken_promise, or
    // another message) around the promise date.
    // A follow-up is any event on the same invoice that came after the
    // promise was made (not after the promise_date — a payment that
    // arrives early still counts).
    const followUps = customer.events.filter(
      (e) =>
        e !== p &&
        e.invoice_id === p.invoice_id &&
        e.date >= p.date &&
        (e.type === 'payment' || e.type === 'broken_promise' || e.type === 'reply'),
    )

    // If the promise date has passed and there's zero follow-up, it's
    // unverified — we don't know what actually happened.
    if (p.promise_date < today && followUps.length === 0) {
      conflicts.push({
        type: 'unverified',
        severity: 'info',
        title: t('Unverified promise on {bill}', { bill: p.invoice_id }),
        detail: t('{name} promised {date} but there is no follow-up recorded. Did they pay, miss, or is the record incomplete?', { name: customer.name, date: fmtDate(p.promise_date) }),
        events: [p],
      })
    }
  }
  return conflicts
}

// ── Public API ───────────────────────────────────────────────────────

/** Run all detectors on one customer. Returns [] when clean. */
export function detectConflicts(customer, today) {
  return [
    ...conflictingPromises(customer),
    ...duplicatePayments(customer),
    ...balanceErrors(customer),
    ...changedPaymentDates(customer),
    ...reversedTransactions(customer),
    ...unverifiedPromises(customer, today),
  ]
}

/** Quick count for the sidebar badge. */
export const conflictCount = (customer, today) =>
  detectConflicts(customer, today).filter((c) => c.severity === 'warning').length

// ── Helpers ──────────────────────────────────────────────────────────

function daysBetween(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000)
}

const fmtDate = (d) => (d ? formatDate(d) : '—')
