// What one customer bought, paid and still owes, as a WhatsApp message. Worked out from the ledger, never written by AI.
import { balance, formatDate, openBills, rupees } from './advice.js'
import { t } from './i18n.js'

const BILLS = 10 // the most listed one by one; a longer message is hard to read, and WhatsApp may cut it
const PAYMENTS = 6

const sum = (list, of) => Math.round(list.reduce((total, one) => total + of(one), 0) * 100) / 100

// One payment that went to several bills is saved in parts. The customer paid once, so it is shown once.
export function payments(customer) {
  const list = []
  let open = null // a payment whose parts are still being added up
  for (const e of customer.events.filter((e) => e.type === 'payment' && e.amount > 0)) {
    const whole = Number(/\(₹[\d,.]+ of ₹([\d,.]+) went to this bill\)$/.exec(e.text)?.[1].replace(/,/g, '')) || 0
    if (open && open.whole === whole && open.date === e.date && open.amount + e.amount <= whole + 0.005) {
      open.amount = sum([open, e], (p) => p.amount)
      continue
    }
    const one = { date: e.date, amount: e.amount, whole }
    open = whole ? one : null
    list.push(one)
  }
  return list.map(({ date, amount }) => ({ date, amount }))
}

// Returns the message, with *stars* where WhatsApp shows bold letters.
export function statement(customer, { shop, today }) {
  const day = (date) => formatDate(date) + (date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`)
  const unpaid = openBills(customer)
  const paid = payments(customer)
  const due = sum(unpaid, balance)
  const word = (s) => s.replace(/[*_~`\n]/g, ' ').trim() // these would change how WhatsApp shows the rest

  const bills = unpaid.slice(0, BILLS).map((b) => '• ' + [
    b.issued_date && b.issued_date !== b.due_date ? t('{date}: {amount}', { date: day(b.issued_date), amount: rupees(b.amount) }) : rupees(b.amount),
    b.item && word(b.item),
    b.paid > 0 && t('{paid} paid, {left} left', { paid: rupees(b.paid), left: rupees(balance(b)) }),
    t('due {date}', { date: day(b.due_date) }),
  ].filter(Boolean).join(', '))
  const more = unpaid.slice(BILLS)
  if (more.length) bills.push('• ' + t(more.length === 1 ? '{n} more bill: {amount}' : '{n} more bills: {amount}', { n: more.length, amount: rupees(sum(more, balance)) }))

  const came = paid.slice(-PAYMENTS).reverse().map((p) => '• ' + t('{date}: {amount}', { date: day(p.date), amount: rupees(p.amount) }))
  const before = paid.slice(0, -PAYMENTS)
  if (before.length) came.push('• ' + t('Before that: {amount}', { amount: rupees(sum(before, (p) => p.amount)) }))

  return [
    `*${word(shop)}*\n${t('Account of {name}, {date}', { name: word(customer.name), date: day(today) })}`,
    bills.length && `*${t('Bills to pay')}*\n${bills.join('\n')}`,
    came.length && `*${t('Payments received')}*\n${came.join('\n')}`,
    due > 0 ? `*${t('Total to pay: {amount}', { amount: rupees(due) })}*` : `*${t('Everything is paid. Thank you!')}*`,
    t('If anything looks wrong, please tell us.'),
  ].filter(Boolean).join('\n\n')
}
