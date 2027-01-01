import Headline from './Headline.jsx'
import { Columns, Donut } from './Charts.jsx'
import { promises } from './history.js'
import { daysLate, overdueBills, today } from './store.js'
import { balance, rupees } from './advice.js'
import { acceptedCount, recoveredAfterMessages, totals } from './analytics.js'
import { lessons } from './lessons.js'
import { t } from './i18n.js'

export default function Analytics({ customers, onOpen }) {
  const all = totals(customers)
  const recovered = recoveredAfterMessages(customers)
  const days = lessons(customers).filter((l) => l.worked).map((l) => l.days).sort((a, b) => a - b)
  const usual = days[Math.floor(days.length / 2)]
  const approved = acceptedCount(customers)
  const kept = customers.flatMap((c) => promises(c, today)).filter((p) => p.status === 'Paid').length

  const late = customers.flatMap(overdueBills).map((i) => ({ days: daysLate(i.due_date), left: balance(i) }))
  const ageing = [
    [t('1–15 days'), 1, 15],
    [t('16–45 days'), 16, 45],
    [t('Over 45 days'), 46, Infinity],
  ].map(([label, from, to]) => [label, late.filter((i) => i.days >= from && i.days <= to).reduce((s, i) => s + i.left, 0)])

  return (
    <>
      <Headline
        title={t('Came in after your messages')}
        value={rupees(recovered)}
        text={[
          days.length ? t(usual === 1 ? '{n} messages led to payment, usually within {d} day.' : '{n} messages led to payment, usually within {d} days.', { n: days.length, d: usual }) : t('0 messages led to payment.'),
          t('{a} of {b} promises were kept.', { a: kept, b: all.promises }),
          approved && t(approved === 1 ? 'You approved {n} message here.' : 'You approved {n} messages here.', { n: approved }),
        ].filter(Boolean).join(' ')}
      />

      <section className="panel chart">
        <h3>{t('Who owes the most')}</h3>
        <Columns customers={customers} onOpen={onOpen} />
      </section>

      <section className="panel">
        <h3>{t('How late is the money?')}</h3>
        <Donut data={ageing} />
      </section>
    </>
  )
}
