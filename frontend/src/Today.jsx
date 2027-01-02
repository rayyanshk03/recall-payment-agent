import { ArrowRight } from 'lucide-react'
import Headline from './Headline.jsx'
import Sale from './Sale.jsx'
import Reminder from './Reminder.jsx'
import Install from './Install.jsx'
import { Paste } from './Shared.jsx'
import { UpiSetup } from './PayLink.jsx'
import { formatDate, openBills, rupees } from './advice.js'
import { collectedInMonth, promises } from './history.js'
import { outlook, pakka } from './pakka.js'
import { alerts } from './promises.js'
import { planRound } from './round.js'
import { overdue, owed, today } from './store.js'
import { t } from './i18n.js'
import { Say } from './Say.jsx'

const sum = (list) => list.reduce((s, c) => s + owed(c), 0)

export default function Today({ customers, onSale, onOpen, onRound, onPaste }) {
  const open = customers.flatMap(openBills)
  const plan = planRound(customers, today)
  const doing = (action) => plan.filter((p) => p.decision.action === action).length
  const contact = plan.length - doing('wait')

  // Dates that slipped by first, then the ones still ahead.
  const late = alerts(customers, today).filter((a) => a.type === 'overdue').map((a) => ({ ...a.promise, customer: a.customer, late: true }))
  const ahead = customers
    .flatMap((c) => promises(c, today).filter((p) => p.status === 'Upcoming' && owed(c) > 0).map((p) => ({ ...p, customer: c })))
    .sort((a, b) => (a.promise_date ?? '').localeCompare(b.promise_date ?? ''))
  const promised = [...late, ...ahead].slice(0, 5)

  const next = outlook(customers, today)

  return (
    <>
      <Headline
        title={t('Money waiting')}
        value={rupees(sum(customers))}
        text={!customers.length ? t('Start with one person who owes you. Type it below.') : t(open.length === 1 ? '{n} open bill. {late} is overdue, and {month} came in this month.' : '{n} open bills. {late} is overdue, and {month} came in this month.', { n: open.length, late: rupees(customers.reduce((s, c) => s + overdue(c), 0)), month: rupees(collectedInMonth(customers, today)) })}
      />

      <Sale customers={customers} onSale={onSale} onOpen={onOpen} />
      {open.length > 0 && <Paste onPaste={onPaste} />}

      {plan.length > 0 && (
        <button className="round-call" onClick={onRound}>
          <span>
            <strong>{contact ? t(contact === 1 ? '{n} person to contact today' : '{n} people to contact today', { n: contact }) : t('Nobody to chase today')}</strong>
            {doing('wait') > 0 && <small>{t(contact ? 'Recall says leave the other {n} alone for now.' : 'Recall says leave {n} alone for now.', { n: doing('wait') })}</small>}
          </span>
          <ArrowRight size={44} />
        </button>
      )}
      <Install />
      <Reminder />
      <UpiSetup />

      <section className="plain-list">
        <h3>{t('Promised next')}</h3>
        {next.promised > 0 && (
          <p className="outlook">
            <Say text="{all} is promised. Going by past promises, expect {likely}." all={rupees(next.promised)} likely={<strong>{rupees(next.likely)}</strong>} />
            {next.untested > 0 && ' ' + t('{amount} is from people whose word is still untested.', { amount: rupees(next.untested) })}
          </p>
        )}
        {promised.length === 0 && <p className="muted">{t('No open promises.')}</p>}
        {promised.map((p, i) => (
          <button className="task" key={i} onClick={() => onOpen(p.customer.id)}>
            <span className="who"><strong>{p.customer.name}</strong><small>{p.customer.business}</small></span>
            <span className="word-for">{t(pakka(p.customer, today)?.word ?? 'First promise')}</span>
            <span className={p.late ? 'when late' : 'when'}>{!p.promise_date ? t('No date given') : p.late ? t('{date}, not paid', { date: formatDate(p.promise_date) }) : formatDate(p.promise_date)}</span>
            <span className="money"><strong>{rupees(owed(p.customer))}</strong></span>
          </button>
        ))}
      </section>
    </>
  )
}
