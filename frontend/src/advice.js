// Rule-based suggestions, used when the backend (Hindsight + Groq) is not running.
// They read the same events, so the app still shows what memory changes.
import { worksFor } from './analytics.js'
import { hindi, t } from './i18n.js'

export const rupees = (n) => '₹' + n.toLocaleString('en-IN')

const dayMonth = (d, locale, month) => new Date(d + 'T00:00:00').toLocaleDateString(locale, { day: 'numeric', month })
// For what is saved: the history stays in one language.
export const englishDate = (d) => dayMonth(d, 'en-IN', 'short')
export const formatDate = (d) => (hindi ? dayMonth(d, 'hi-IN', 'long') : englishDate(d))

// The name an approach is saved under. Lessons are counted by it, so it is never the translated title.
export const approachOf = (advice) => (advice.strategy ?? advice.plain ?? (hindi ? 'Message' : advice.title)).slice(0, 60)
const titled = (plain) => ({ title: t(plain), plain })

export const balance = (invoice) => invoice.amount - invoice.paid

// Unpaid bills, the one due first at the front. Money is asked for, and taken off, in this order.
export const openBills = (customer) => customer.invoices.filter((i) => balance(i) > 0).sort((a, b) => a.due_date.localeCompare(b.due_date))
export const openInvoice = (customer) => openBills(customer)[0]

export function status(customer, today) {
  const invoice = openInvoice(customer)
  if (!invoice) return { label: 'Paid', tone: 'good' }
  const missed = customer.events.filter((e) => e.type === 'broken_promise').length
  if (missed) return { label: `${missed} missed`, tone: 'bad' }
  if (invoice.due_date < today) return { label: 'Overdue', tone: 'warn' }
  return { label: 'Not due yet', tone: 'calm' }
}

// A dispute stops mattering once the customer promises or pays on that bill again.
export function openDispute(customer, invoice) {
  const events = customer.events.filter((e) => e.invoice_id === invoice.id)
  const at = events.findLastIndex((e) => e.type === 'reply' && /disput/i.test(e.text))
  if (at < 0) return null
  return events.slice(at + 1).some((e) => e.type === 'promise' || e.type === 'payment') ? null : events[at]
}

// Everything to ask for in one message: all the overdue bills, or the ones due on the next day something is due.
// Another bill is left out while it is disputed, or while the day promised for it has not passed.
export function asking(customer, today) {
  const [first, ...others] = openBills(customer)
  if (!first) return null
  const promised = (bill) => {
    const last = customer.events.findLast((e) => e.invoice_id === bill.id && ['promise', 'payment', 'broken_promise'].includes(e.type))
    return last?.type === 'promise' && last.promise_date >= today
  }
  const together = (bill) => (first.due_date < today ? bill.due_date < today : bill.due_date === first.due_date)
  // While the first bill is disputed the message is about that bill alone.
  const bills = openDispute(customer, first) ? [first] : [first, ...others.filter((b) => together(b) && !openDispute(customer, b) && !promised(b))]
  const amount = Math.round(bills.reduce((sum, b) => sum + balance(b), 0) * 100) / 100
  return { bills, amount, text: bills.length > 1 ? t('{amount} ({n} bills)', { amount: rupees(amount), n: bills.length }) : rupees(amount) }
}

// What to say on the phone, when the message is a script for a call.
export const callScript = (message) => /^(?:Call script|फ़ोन पर कहें): "(.*)"$/.exec(message ?? '')?.[1]

// What to say again once an approach has led to a payment.
export const REPEAT = {
  'Instalment plan': (name, due, half) => [t('Open with two instalments'), t('Hi {name}, to keep it easy, could you pay {half} now and the rest of the {due} in 15 days?', { name, due, half })],
  'Phone call': (name, due) => [t('Call instead of texting'), t("Call script: \"Hi {name}, I'm calling about the {due}. Which day can you send it?\"", { name, due })],
  'Evening call': (name, due) => [t('Call after 7 PM'), t('Call script: "Hi {name}, hope the shop went well today. Can we settle the {due} this week?"', { name, due })],
  'UPI link': (name, due) => [t('Ask for a UPI payment'), t('Hi {name}, {due} is due. Could you pay it by UPI today?', { name, due })],
  'GST invoice copy': (name, due) => [t('Attach the GST invoice copy'), t('Hi {name}, sharing the GST invoice copy for your accountant. Could the {due} be released this week?', { name, due })],
  'Saturday reminder': (name, due) => [t('Ask on Saturday evening'), t('Hi {name}, hope the bazaar went well. Could you send the {due} tonight?', { name, due })],
  'Afternoon message': (name, due) => [t('Message after noon'), t('Hi {name}, a gentle reminder about {due}. Whenever convenient this week is fine.', { name, due })],
  // The owner decides on discounts, so the message never offers one.
  'Early-payment discount': (name, due) => [t('Ask for payment in three days'), t('Hi {name}, could you clear the {due} within the next three days?', { name, due })],
  'Friendly reminder': (name, due) => [t('Keep it short and friendly'), t('Hi {name}, a small reminder about the {due}. Thank you!', { name, due })],
}

export function advise(customer, today, useMemory) {
  const invoice = openInvoice(customer)
  if (!invoice) return null
  const { amount, text: due } = asking(customer, today)
  const half = rupees(Math.ceil(amount / 2))
  const name = customer.name.split(' ')[0]
  const notDue = invoice.due_date >= today
  const generic = {
    ...titled(notDue ? 'Send a standard heads-up' : 'Send a standard reminder'),
    message: notDue
      ? t('Hi {name}, a quick note that {due} is due on {date}. Thank you.', { name, due, date: formatDate(invoice.due_date) })
      : t('Hi {name}, {due} is overdue. Please pay at the earliest. Thank you.', { name, due }),
    reason: t('No history used. Every customer gets this same message.'),
    evidence: [],
  }
  if (!useMemory) return generic

  const events = customer.events
  if (events.length === 0) return { ...generic, reason: t('No history yet for this customer.') }
  const broken = events.filter((e) => e.invoice_id === invoice.id && e.type === 'broken_promise')
  const worked = worksFor(customer).find((row) => row.worked > 0)
  const proof = worked ? events.filter((e) => e.strategy === worked.strategy) : []

  const dispute = openDispute(customer, invoice)
  if (dispute)
    return {
      ...titled('Settle the dispute before asking again'),
      message: t('Hi {name}, you raised a question about the quantity on this bill. Can we go through the delivery note together this week and close it?', { name }),
      reason: t('A reminder will not work while the bill is disputed.'),
      evidence: [dispute],
    }

  const parts = events.filter((e) => e.type !== 'payment' && /instalment|in parts/i.test(e.text))
  if (parts.length && broken.length)
    return {
      strategy: 'Instalment plan',
      title: t('Offer two instalments'),
      message: t('Hi {name}, to make this easier, could you pay {half} now and the rest in 15 days?', { name, half }),
      reason: worked?.strategy === 'Instalment plan'
        ? t(broken.length === 1 ? '{n} promised date was missed on this bill. Paying in parts has worked before.' : '{n} promised dates were missed on this bill. Paying in parts has worked before.', { n: broken.length })
        : t('A promised date was missed, and this customer asked to pay in parts.'),
      evidence: [...broken, ...parts].sort((a, b) => a.date.localeCompare(b.date)),
    }

  if (broken.length)
    return {
      ...titled('Ask for part payment today'),
      message: t('Hi {name}, the date we agreed has passed. Can you send part of the {due} today and confirm when the rest follows?', { name, due }),
      reason: t('A promised date was missed, so another open date is unlikely to help.'),
      evidence: broken,
    }

  const payday = events.filter((e) => /on the 10th/i.test(e.text))
  if (payday.length)
    return {
      ...titled('Time it around their cash flow'),
      message: t('Hi {name}, a gentle reminder about {due}. Could you confirm the transfer date?', { name, due }),
      reason: t('Their own clients pay on the 10th, so money arrives just after that.'),
      evidence: payday,
    }

  if (worked) {
    // An approach the owner named themselves has no script here, so repeat it with a plain message.
    const script = REPEAT[worked.strategy] ?? REPEAT['Friendly reminder']
    const [title, message] = script(name, due, half)
    const offer = worked.strategy === 'Early-payment discount' ? ' ' + t('It is your call whether to offer it again.') : ''
    return {
      title: REPEAT[worked.strategy] ? title : t(worked.strategy),
      strategy: worked.strategy,
      message,
      reason: t(worked.tried === 1 ? '“{what}” led to payment {a} of {b} time.' : '“{what}” led to payment {a} of {b} times.', { what: t(worked.strategy), a: worked.worked, b: worked.tried }) + offer,
      evidence: proof,
    }
  }

  return {
    ...generic,
    ...titled('Keep it short and friendly'),
    reason: t(events.some((e) => e.type === 'broken_promise') ? 'No approach has worked yet.' : 'No missed promises so far.'),
    evidence: events.slice(-2),
  }
}
