// Memory-evolution stages for one customer: how Recall's understanding grew over time.
// Built from the recorded events, not from a template.
import { formatDate } from './advice.js'
import { t } from './i18n.js'

const LABEL = {
  Unknown: t('Unknown customer'),
  FirstBill: t('First bill opened'),
  FirstPromise: t('First promise recorded'),
  FirstMiss: t('First missed promise'),
  FirstPart: t('First part payment'),
  StrategyWorked: t('Strategy that worked'),
  Current: t('What Recall knows today'),
}

const same = (a, b) => a.invoice_id === b.invoice_id

export function stages(customer, today) {
  const events = customer.events
  const out = []
  if (events.length === 0) {
    out.push({ key: 'Unknown', label: LABEL.Unknown, date: today, learned: t('No history yet for {name}. Recall would send a plain reminder.', { name: customer.name }) })
    return out
  }

  const first = events[0]
  out.push({
    key: 'Unknown', label: LABEL.Unknown, date: first.date,
    learned: t('Before this, Recall knew nothing about {name}. Any suggestion would be a plain reminder.', { name: customer.name }),
  })

  const promise = events.find((e) => e.type === 'promise')
  if (promise) {
    out.push({
      key: 'FirstPromise', label: LABEL.FirstPromise, date: promise.date,
      learned: t(promise.promise_date ? '{name} committed to a date ({date}). Recall starts tracking reliability for this customer.' : '{name} committed to a date. Recall starts tracking reliability for this customer.', { name: customer.name, date: promise.promise_date && formatDate(promise.promise_date) }),
    })
  }

  const miss = events.find((e) => e.type === 'broken_promise')
  if (miss) {
    const before = events.slice(0, events.indexOf(miss))
    const missesBefore = before.filter((e) => e.type === 'broken_promise').length
    out.push({
      key: 'FirstMiss', label: missesBefore ? t('Another missed promise') : LABEL.FirstMiss, date: miss.date,
      learned: t('Reliability drops. From now on Recall will not trust the next open promise alone — it will suggest a different ask.'),
    })
  }

  // The first payment that followed a strategy, with no broken promise in between — the first "approach that worked".
  for (let i = 0; i < events.length; i++) {
    const e = events[i]
    if (e.type !== 'payment') continue
    for (let j = i - 1; j >= 0; j--) {
      const x = events[j]
      if (!same(x, e)) continue
      if (x.type === 'broken_promise') break
      if (x.type === 'message' && x.strategy) {
        out.push({
          key: 'StrategyWorked', label: LABEL.StrategyWorked, date: e.date,
          learned: t('The owner tried “{what}” and the money came in. Recall now has evidence of an approach that works with this customer, and will suggest it again when promises fail.', { what: t(x.strategy) }),
        })
        i = events.length
        break
      }
    }
  }

  const part = events.find((e, i) => {
    if (e.type !== 'payment' || !e.amount) return false
    const invoice = customer.invoices.find((inv) => inv.id === e.invoice_id)
    return invoice && e.amount < invoice.amount
  })
  if (part && !out.some((s) => s.key === 'StrategyWorked')) {
    out.push({
      key: 'FirstPart', label: LABEL.FirstPart, date: part.date,
      learned: t('A part payment arrived — {amount} of {all}. A sign of willingness to pay, not refusal.', { amount: formatMoney(part.amount), all: formatMoney(customer.invoices.find((i) => i.id === part.invoice_id)?.amount || 0) }),
    })
  }

  // Current state: what the latest advice would draw on.
  const missesTotal = events.filter((e) => e.type === 'broken_promise').length
  const payTotal = events.filter((e) => e.type === 'payment').length
  const strategies = Array.from(new Set(events.filter((e) => e.type === 'message' && e.strategy).map((e) => e.strategy)))
  out.push({
    key: 'Current', label: LABEL.Current, date: today,
    learned: [
      t(missesTotal === 1 ? '{n} missed promise' : '{n} missed promises', { n: missesTotal }) + ', ' + t(payTotal === 1 ? '{n} payment' : '{n} payments', { n: payTotal }),
      ...(strategies.length ? [t('approaches tried: {list}', { list: strategies.slice(0, 3).map((s) => t(s)).join('; ') })] : []),
    ].join(', ') + t('. The next recommendation uses all of this.'),
  })

  return out
}

const formatMoney = (n) => '₹' + Number(n || 0).toLocaleString('en-IN')
