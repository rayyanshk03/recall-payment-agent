// The facts about one customer: bills, promises, payments and the full timeline.
import { balance, formatDate, rupees } from './advice.js'
import { outcome, promises } from './history.js'
import { today } from './store.js'
import { t } from './i18n.js'

const KINDS = { invoice: 'Invoice created', promise: 'Promise', broken_promise: 'Missed promise', payment: 'Payment', reply: 'Reply', message: 'You sent' }
const TONES = { Paid: 'good', Worked: 'good', Missed: 'bad', 'No payment': 'bad', 'Paid late': 'warn', Moved: 'warn', Upcoming: 'calm', Waiting: 'calm' }

const Chip = ({ label }) => <span className={'chip ' + TONES[label]}>{t(label)}</span>

export function Bills({ customer }) {
  return (
    <section className="panel scroll">
      <h3>{t('Bills')}</h3>
      <table>
        <thead>
          <tr><th>{t('Invoice')}</th><th>{t('Amount')}</th><th>{t('Terms')}</th><th>{t('Due')}</th><th>{t('Unpaid')}</th></tr>
        </thead>
        <tbody>
          {customer.invoices.map((i) => (
            <tr key={i.id}>
              <td>{i.id}{i.item && <small>{i.item}</small>}</td>
              <td>{rupees(i.amount)}</td>
              <td>{i.terms_days != null ? t('{n} days', { n: i.terms_days }) : '–'}</td>
              <td>{formatDate(i.due_date)}</td>
              <td>{balance(i) ? rupees(balance(i)) : t('Paid')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export function Records({ customer }) {
  const made = promises(customer, today).reverse()
  const paid = customer.events.filter((e) => e.type === 'payment').reverse()
  return (
    <div className="split even">
      <section className="panel">
        <h3>{t('Promise history')}</h3>
        {made.length === 0 && <p className="muted">{t('No promises recorded.')}</p>}
        {made.map((p, i) => (
          <p className="record" key={i}>
            <span>{p.promise_date ? t('For {date}', { date: formatDate(p.promise_date) }) : t('Made {date}', { date: formatDate(p.date) })}</span>
            <Chip label={p.status} />
          </p>
        ))}
      </section>
      <section className="panel">
        <h3>{t('Payment history')}</h3>
        {paid.length === 0 && <p className="muted">{t('No payments recorded.')}</p>}
        {paid.map((p, i) => (
          <p className="record" key={i}>
            <span>{formatDate(p.date)} · {p.invoice_id}</span>
            <strong>{p.amount ? rupees(p.amount) : '–'}</strong>
          </p>
        ))}
      </section>
    </div>
  )
}

export function Timeline({ customer }) {
  const bills = customer.invoices
    .filter((i) => i.issued_date)
    .map((i) => ({ date: i.issued_date, type: 'invoice', text: t('{bill}: {amount} credit given, {n}-day terms.', { bill: i.id, amount: rupees(i.amount), n: i.terms_days }) + (i.item ? ` ${i.item}` : '') }))
  // Stable sort: a bill comes before anything recorded on the same day.
  const entries = [...bills, ...customer.events].sort((a, b) => a.date.localeCompare(b.date))
  return (
    <section className="panel">
      <h3>{t('Timeline')}</h3>
      <ol>
        {entries.map((e, i) => (
          <li key={i}>
            <time>{formatDate(e.date)}</time>
            <span className={'kind ' + e.type}>{t(KINDS[e.type])}</span>
            <p>
              {e.text}
              {e.type === 'message' && e.strategy && (
                <span className="strategy">{t(e.strategy)} <Chip label={outcome(customer, e)} /></span>
              )}
            </p>
          </li>
        ))}
      </ol>
    </section>
  )
}
