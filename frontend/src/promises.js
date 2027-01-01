// Autonomous Promise Tracker
// Detects promise deadlines, auto-flags overdue ones, and generates proactive alerts.
// No manual "mark as missed" needed: the system checks the calendar.

import { englishDate, openInvoice, formatDate } from './advice.js'
import { t } from './i18n.js'

// A promise with a date that has passed without a payment after it → auto-missed.
export function promiseState(customer, promise, today) {
  const after = customer.events
    .slice(customer.events.indexOf(promise) + 1)
    .filter((e) => e.invoice_id === promise.invoice_id)

  // Stop at the next promise (a renewed commitment replaces this one)
  const nextPromise = after.findIndex((e) => e.type === 'promise')
  const window = nextPromise < 0 ? after : after.slice(0, nextPromise)

  const paid = window.find((e) => e.type === 'payment')
  const explicitMiss = window.some((e) => e.type === 'broken_promise')
  const next = after[nextPromise]

  if (paid) return { status: 'paid', label: t('Paid'), tone: 'good' }
  if (explicitMiss) return { status: 'missed', label: t('Promise broken'), tone: 'bad' }
  // A new day given in time moves the promise. Given after the day had passed, the promise was missed.
  if (next && promise.promise_date && next.date > promise.promise_date) return { status: 'missed', label: t('Missed'), tone: 'bad' }
  if (next) return { status: 'moved', label: next.promise_date ? t('Moved to {date}', { date: formatDate(next.promise_date) }) : t('Replaced'), tone: 'warn' }
  if (!promise.promise_date) return { status: 'open', label: t('No date set'), tone: 'calm' }

  const daysUntil = Math.round((new Date(promise.promise_date) - new Date(today)) / 86400000)

  if (daysUntil < 0) return { status: 'overdue', label: t('{n}d overdue', { n: Math.abs(daysUntil) }), tone: 'bad' }
  if (daysUntil === 0) return { status: 'due_today', label: t('Due today'), tone: 'warn' }
  if (daysUntil <= 2) return { status: 'soon', label: t('Due in {n}d', { n: daysUntil }), tone: 'warn' }
  return { status: 'upcoming', label: t('Due {date}', { date: formatDate(promise.promise_date) }), tone: 'calm' }
}

// All promises for a customer, enriched with computed state
export function customerPromises(customer, today) {
  return customer.events
    .filter((e) => e.type === 'promise')
    .map((e) => ({
      ...e,
      state: promiseState(customer, e, today),
      customer,
    }))
    .reverse() // newest first
}

// The promise that counts now: the last one on the open bill, until it is paid.
export function currentPromise(customer, today) {
  const invoice = openInvoice(customer)
  const promise = invoice && customer.events.findLast((e) => e.type === 'promise' && e.invoice_id === invoice.id)
  return promise && promiseState(customer, promise, today).status !== 'paid' ? promise : null
}

// The customer named another day. The old promise stays in the history, because moving it says something about them.
export const moreTime = (promise, promise_date, today) => ({
  date: today,
  type: 'promise',
  invoice_id: promise.invoice_id,
  text: `Asked for more time.${promise.promise_date ? ` Before this, the day was ${englishDate(promise.promise_date)}.` : ''}`,
  promise_date,
  moved_from: promise.promise_date,
})

// Proactive alerts across all customers — the system spots what needs attention
export function alerts(customers, today) {
  const items = []

  for (const c of customers) {
    const invoice = openInvoice(c)
    if (!invoice) continue

    const promises = customerPromises(c, today)
    for (const p of promises) {
      if (p.state.status === 'due_today') {
        items.push({
          urgency: 1,
          type: 'due_today',
          icon: '⏰',
          title: `${c.name}'s promise expires today`,
          detail: `Said "${p.text}" — watch for payment on ${c.business}'s account`,
          customer: c,
          promise: p,
        })
      }
      if (p.state.status === 'overdue') {
        items.push({
          urgency: 0,
          type: 'overdue',
          icon: '🚨',
          title: `${c.name} missed a promised date`,
          detail: `Promised "${p.text}" by ${p.promise_date} — no payment received`,
          customer: c,
          promise: p,
        })
      }
      if (p.state.status === 'soon') {
        items.push({
          urgency: 2,
          type: 'soon',
          icon: '📋',
          title: `${c.name}'s deadline is ${p.state.label.toLowerCase()}`,
          detail: `Promised "${p.text}" — follow up if nothing arrives`,
          customer: c,
          promise: p,
        })
      }
    }
  }

  // Most urgent first: overdue → due today → soon
  return items.sort((a, b) => a.urgency - b.urgency)
}

// What the agent recommends after a promise is missed — no need for the owner to explain
export function nextStep(customer, promise, today) {
  const missed = customer.events.filter((e) => e.type === 'broken_promise').length
  const overdue = promiseState(customer, promise, today).status === 'overdue'
  const partials = customer.events.filter((e) => e.type === 'payment' && e.amount > 0)

  if (!overdue) return null

  if (missed >= 3)
    return {
      action: t('Escalate: call or visit'),
      reason: t('{n} promises missed with no follow-through. Text messages alone are not working.', { n: missed }),
    }

  if (partials.length > 0)
    return {
      action: t('Offer a structured instalment plan'),
      reason: t('They have made partial payments before ({n} times). Breaking the amount down works with this customer.', { n: partials.length }),
    }

  if (missed >= 1)
    return {
      action: t('Ask for a smaller part payment today'),
      reason: t('A new open-ended promise is unlikely to hold. Asking for part today creates accountability.'),
    }

  return {
    action: t('Send a firm follow-up'),
    reason: t('The promised date has passed. A direct reminder shows this is being tracked.'),
  }
}
