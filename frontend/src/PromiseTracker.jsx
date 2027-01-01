import { useState } from 'react'
import { AlertTriangle, CheckCircle, Clock, CalendarClock } from 'lucide-react'
import { currentPromise, customerPromises, moreTime, nextStep } from './promises.js'
import { formatDate, rupees, balance, openInvoice } from './advice.js'
import { today } from './store.js'
import { t } from './i18n.js'

const ICONS = { paid: CheckCircle, moved: CalendarClock, missed: AlertTriangle, overdue: AlertTriangle, due_today: Clock, soon: Clock, upcoming: Clock, open: Clock }

const dayAfter = (date) => new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10)

// Two different things: the customer moved the day, or the owner typed it wrong. Only the first says anything about them.
function ChangeDate({ promise, missed, onMove, onFix, onClose }) {
  const old = promise.promise_date
  const [why, setWhy] = useState(old ? '' : 'fix')
  const [day, setDay] = useState('')
  const min = why === 'fix' || !old || dayAfter(old) < today ? (why === 'fix' ? promise.date : today) : dayAfter(old)
  const submit = (e) => {
    e.preventDefault()
    if (why === 'fix') onFix(day)
    else onMove(day)
    onClose()
  }
  return (
    <form className="change-date" onSubmit={submit}>
      {old && (
        <fieldset>
          <legend>{t('Why is it changing?')}</legend>
          <label><input type="radio" name="why" required checked={why === 'move'} onChange={() => setWhy('move')} />{' '}{t('They asked for more time')}</label>
          {!missed && <label><input type="radio" name="why" checked={why === 'fix'} onChange={() => setWhy('fix')} />{' '}{t('I typed it wrong')}</label>}
        </fieldset>
      )}
      <label>{old ? t('New date') : t('Promised date')} <input type="date" required min={min} value={day} onChange={(e) => setDay(e.target.value)} /></label>
      <div className="actions">
        <button className="primary">{t('Save date')}</button>
        <button type="button" className="secondary" onClick={onClose}>{t('Cancel')}</button>
      </div>
      {why && old && <small>{why === 'move' ? t('{date} stays in the history, so Recall knows the day moved.', { date: formatDate(old) }) : t('The date is corrected. Nothing counts against the customer.')}</small>}
    </form>
  )
}

export default function PromiseTracker({ customer, onAdd, onRedate }) {
  const [changing, setChanging] = useState(false)
  const promises = customerPromises(customer, today)
  if (promises.length === 0) return null

  const invoice = openInvoice(customer)
  const current = currentPromise(customer, today)
  const active = promises.find((p) => p.state.status === 'overdue' || p.state.status === 'due_today')
  const step = active ? nextStep(customer, active, today) : null

  return (
    <section className="panel promise-tracker">
      <h3>{t('Promise tracker')}</h3>
      <p className="muted">
        {t('The system tracks every commitment. When a deadline passes without payment, it flags automatically — no manual check needed.')}
      </p>

      {step && (
        <div className="auto-step">
          <AlertTriangle size={16} />
          <div>
            <strong>{step.action}</strong>
            <small>{step.reason}</small>
          </div>
        </div>
      )}

      <ol className="promise-list">
        {promises.map((p, i) => {
          const Icon = ICONS[p.state.status] || Clock
          const { state, customer: _, ...event } = p
          const mine = current && i === promises.findIndex((x) => x.invoice_id === current.invoice_id) // newest first
          return (
            <li key={i} className={'promise-item ' + p.state.tone}>
              <span className="promise-icon"><Icon size={16} /></span>
              <div className="promise-body">
                <div className="promise-head">
                  <strong>{p.text || t('Promise recorded')}</strong>
                  <span className={'tag ' + p.state.tone}>{p.state.label}</span>
                </div>
                <small className="muted">
                  {t('Logged {date}', { date: formatDate(p.date) })}
                  {p.promise_date && <> · {t('deadline {date}', { date: formatDate(p.promise_date) })}</>}
                  {p.invoice_id && invoice && <> · {p.invoice_id} ({rupees(balance(invoice))})</>}
                </small>
                {mine && !changing && <button className="secondary" onClick={() => setChanging(true)}>{p.promise_date ? t('Change date') : t('Add date')}</button>}
                {mine && changing && (
                  <ChangeDate promise={event} missed={state.status === 'missed'} onClose={() => setChanging(false)} onMove={(day) => onAdd(moreTime(event, day, today))} onFix={(day) => onRedate(event, day)} />
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
