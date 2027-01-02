import { useEffect, useState } from 'react'
import { AlertTriangle, Footprints, Hourglass, Zap, TrendingUp, Clock, FileText } from 'lucide-react'
import { advise, approachOf, asking, balance, formatDate, openBills, openInvoice, rupees } from './advice.js'
import { decide } from './round.js'
import { fromShop, overdue, owed, today } from './store.js'
import { adviseWithShop, lessonText } from './lessons.js'
import Reply from './Reply.jsx'
import { post } from './api.js'
import { entry } from './pay.js'
import { usePayLink } from './PayLink.jsx'
import { whatsapp } from './people.js'
import { behaviourScore } from './score.js'
import { whatIf, worksFor } from './analytics.js'
import { stages } from './evolution.js'
import Ask from './Ask.jsx'
import PakkaMeter from './PakkaMeter.jsx'
import PromiseTracker from './PromiseTracker.jsx'
import ConflictBanner from './ConflictBanner.jsx'
import Statement from './Statement.jsx'
import EditCustomer from './EditCustomer.jsx'
import { Bills, Records, Timeline } from './Profile.jsx'
import { LOCALE, hindi, lang, t } from './i18n.js'
import { Say } from './Say.jsx'

const TABS = [
  { id: 'action', label: 'Action', icon: Zap },
  { id: 'insights', label: 'Insights', icon: TrendingUp },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'details', label: 'Details', icon: FileText },
]

// The daily round can say "not today". Show that before any message to send.
function PlanNote({ decision }) {
  if (decision?.action !== 'wait' && decision?.action !== 'visit') return null
  const wait = decision.action === 'wait'
  return (
    <section className={'plan-note ' + decision.action}>
      {wait ? <Hourglass size={30} /> : <Footprints size={30} />}
      <div>
        <strong>{wait ? t('Leave alone until {date}', { date: formatDate(decision.until) }) : t('Go in person')}</strong>
        <p>{decision.reason} {wait ? t('The suggestion below is for after that.') : t('The message below is a fallback.')}</p>
      </div>
    </section>
  )
}

function Manage({ onEdit, onRemove }) {
  const [state, setState] = useState('') // '', 'busy' or what went wrong
  const remove = async () => {
    setState('busy')
    setState(await onRemove())
  }
  return (
    <>
      <div className="actions">
        <button className="primary" onClick={onEdit} disabled={state === 'busy'}>{t('Edit details')}</button>
        <button className="secondary remove" onClick={remove} disabled={state === 'busy'}>{state === 'busy' ? t('Deleting…') : t('Delete customer')}</button>
      </div>
      {state && state !== 'busy' && <p role="alert">{state}</p>}
    </>
  )
}

export default function Customer({ customer, customers, memory, setMemory, onAdd, onEdit, onChange, onRedate, onRemove, backend, synced }) {
  const invoice = openInvoice(customer)
  const { advice, source } = useAdvice(customer, customers, memory, backend, synced)
  const [tab, setTab] = useState('action')
  const [editing, setEditing] = useState(false)
  const [slip, setSlip] = useState(false)

  return (
    <>
      {/* ── Header ─────────────────────────────────────── */}
      <div className="cust-header">
        <div className="cust-header-left">
          <span className="mono">{t('Customer')} · {customer.name}</span>
          <h2>{customer.business}</h2>
          <p className="muted">
            {invoice ? t('{bill} · {amount} · due {date}', { bill: invoice.id, amount: rupees(balance(invoice)), date: formatDate(invoice.due_date) }) : t('Fully paid')}
          </p>
          {openBills(customer).length > 1 && <p>{t(overdue(customer) ? '{n} unpaid bills, {total} in all. {late} is overdue.' : '{n} unpaid bills, {total} in all. This one is due first.', { n: openBills(customer).length, total: rupees(owed(customer)), late: rupees(overdue(customer)) })}</p>}
          {!slip && customer.invoices.length > 0 && <button className="secondary slip-open" onClick={() => setSlip(true)}>{t('Send statement')}</button>}
        </div>
        <div className="segment" role="group" aria-label={t('Memory')}>
          {[false, true].map((on) => (
            <button key={String(on)} className={memory === on ? 'on' : ''} aria-pressed={memory === on} onClick={() => setMemory(on)}>
              {on ? t('With memory') : t('Without memory')}
            </button>
          ))}
        </div>
      </div>

      {slip && <Statement customer={customer} onClose={() => setSlip(false)} />}

      <PakkaMeter customer={customer} today={today} />

      {/* ── Tabs ───────────────────────────────────────── */}
      <div className="cust-tabs" role="tablist">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={'cust-tab' + (tab === id ? ' on' : '')}
            onClick={() => setTab(id)}
          >
            <Icon size={15} />
            {t(label)}
          </button>
        ))}
      </div>

      {/* ── Tab panels ─────────────────────────────────── */}
      <div className="cust-panel" role="tabpanel">

        {tab === 'action' && (
          <>
            {memory && <PlanNote decision={decide(customer, today)} />}
            {invoice && !advice && <section className="panel muted">{t('Recall is thinking…')}</section>}
            {advice && <Advice key={`${memory} ${advice.message}`} source={source} advice={advice} memory={memory} onSent={onAdd} onEdit={onEdit} invoiceId={invoice.id} customer={customer} phone={customer.phone} />}
            {invoice && <Reply customer={customer} invoiceId={invoice.id} onAdd={onAdd} onDetails={(set) => onChange(customer.id, set)} ai={backend.ai} />}
            {backend.memory && <Ask key={customer.id} customer={customer} />}
          </>
        )}

        {tab === 'insights' && (
          <>
            <Score customer={customer} />
            <WhatIf customer={customer} />
            <Evolution customer={customer} />
          </>
        )}

        {tab === 'history' && (
          <>
            <PromiseTracker customer={customer} onAdd={onAdd} onRedate={onRedate} />
            <Records customer={customer} />
            <Bills customer={customer} />
            <Timeline customer={customer} />
            <ConflictBanner customer={customer} />
          </>
        )}

        {tab === 'details' && editing && (
          <EditCustomer customer={customer} onClose={() => setEditing(false)} onSave={(...change) => { onChange(customer.id, ...change); setEditing(false) }} />
        )}
        {tab === 'details' && !editing && (
          <>
            <section className="panel">
              <h3>{t('Customer info')}</h3>
              <div className="cust-info-grid">
                <div className="cust-info-row">
                  <small>{t('Name')}</small>
                  <span>{customer.name}</span>
                </div>
                <div className="cust-info-row">
                  <small>{t('Business')}</small>
                  <span>{customer.business}</span>
                </div>
                {customer.phone && (
                  <div className="cust-info-row">
                    <small>{t('Phone')}</small>
                    <span>{customer.phone}</span>
                  </div>
                )}
                {customer.city && (
                  <div className="cust-info-row">
                    <small>{t('City')}</small>
                    <span>{customer.city}</span>
                  </div>
                )}
                {customer.segment && (
                  <div className="cust-info-row">
                    <small>{t('Segment')}</small>
                    <span>{customer.segment}</span>
                  </div>
                )}
                {customer.since && (
                  <div className="cust-info-row">
                    <small>{t('Customer since')}</small>
                    <span>{new Date(customer.since + '-01').toLocaleDateString(LOCALE, { month: 'short', year: 'numeric' })}</span>
                  </div>
                )}
                {invoice && (
                  <>
                    <div className="cust-info-row">
                      <small>{t('Invoice')}</small>
                      <span>{invoice.id}</span>
                    </div>
                    <div className="cust-info-row">
                      <small>{t('Balance')}</small>
                      <span>{rupees(balance(invoice))}</span>
                    </div>
                    <div className="cust-info-row">
                      <small>{t('Due date')}</small>
                      <span>{formatDate(invoice.due_date)}</span>
                    </div>
                    <div className="cust-info-row">
                      <small>{t('Original amount')}</small>
                      <span>{rupees(invoice.amount)}</span>
                    </div>
                  </>
                )}
                <div className="cust-info-row">
                  <small>{t('Total events')}</small>
                  <span>{customer.events.length}</span>
                </div>
              </div>
              <Manage onEdit={() => setEditing(true)} onRemove={() => onRemove(customer)} />
            </section>
            <ConflictBanner customer={customer} />
          </>
        )}
      </div>
    </>
  )
}

// Hindsight adds "| When: … | Involving: …" to a memory. Keep the sentence and the date.
const tidy = (memory) => {
  const [text, ...details] = memory.split(' | ')
  const date = details.join(' ').match(/When: (\d{4}-\d{2}-\d{2})/)?.[1]
  return { text, date }
}

// The server says in English how much it knew.
const basisText = (basis) => {
  const n = /^(\d+) payment or missed-promise records?$/.exec(basis)?.[1]
  return hindi && n ? t('{n} payment or missed-promise records', { n }) : t(basis ?? '')
}

// Asks the backend for a suggestion. Falls back to fixed rules, and says so.
function useAdvice(customer, customers, memory, backend, synced) {
  const live = memory ? backend.memory : backend.ai
  const key = JSON.stringify([customer, memory, synced])
  const [result, setResult] = useState({})
  const rules = () => ({ advice: memory ? adviseWithShop(customer, customers, today) : advise(customer, today, false), source: t('Offline preview: fixed rules, not AI') })

  useEffect(() => {
    if (!live || !openInvoice(customer)) return
    let current = true
    post('advice', { customer, bills: asking(customer, today).bills.map((b) => b.id), today, use_memory: memory, lang, ...(memory && fromShop()) }, 120000).then(
      (a) => current && setResult({
        key,
        advice: { ...a, evidence: a.evidence.map(tidy), shop_evidence: a.shop_evidence?.map((e) => lessonText(tidy(e).text)) },
        source: t(a.source === 'reflect+groq'
          ? 'Hindsight reflect on this history, written by Groq'
          : a.source === 'reflect' ? 'Hindsight reflect on this customer’s history' : 'Written by Groq with no memory'),
      }),
      () => current && setResult({ key, ...rules() }),
    )
    return () => { current = false }
  }, [key, live])

  if (!openInvoice(customer)) return { advice: null }
  if (!live) return rules()
  return result.key === key ? result : { advice: null }
}

function Advice({ advice, source, memory, customer, invoiceId, phone, onSent, onEdit }) {
  const [tone, setTone] = useState('Friendly')
  const [text, setText] = useState(advice.message)
  const [note, setNote] = useState('')
  const pay = usePayLink(customer, advice)

  const pick = (next) => {
    setTone(next)
    setText(next === 'Firm' ? `${advice.message.replace(/^Hi /, 'Dear ')} ${t('Please confirm by today.')}` : advice.message)
  }
  const copy = () => navigator.clipboard.writeText(pay.add(text)).then(() => setNote(t('Copied')), () => setNote(t('Could not copy')))
  const subject = `${invoiceId}: ${advice.title}`
  const mailto = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(pay.add(text))}`
  const sent = () => {
    if (memory) onEdit(advice.message, text)
    onSent({ date: today, type: 'message', invoice_id: invoiceId, text: entry(`Sent: ${text}`, pay.note), strategy: approachOf(advice) })
    setNote(t('Saved to history'))
  }
  const dismiss = () => {
    onSent({ date: today, type: 'feedback', invoice_id: invoiceId, text: `Dismissed suggestion: ${hindi ? approachOf(advice) : advice.title}` })
    setNote(t('Dismissed and recorded. Nothing was sent.'))
  }

  return (
    <section className={memory ? 'panel advice smart' : 'panel advice'}>
      <div className="title">
        <div>
          <small className="label">{t(!memory ? 'Generic reminder' : advice.evidence.length ? 'Based on this customer’s history' : advice.shop_evidence?.length ? 'From similar customers in your shop' : 'No history used')}</small>
          <h3>{advice.title}</h3>
        </div>
        <div className="segment small">
          {['Friendly', 'Firm'].map((way) => (
            <button key={way} className={tone === way ? 'on' : ''} aria-pressed={tone === way} onClick={() => pick(way)}>
              {t(way)}
            </button>
          ))}
        </div>
      </div>
      <small className="source">{source}{advice.style_edits > 0 && '. ' + t(advice.style_edits === 1 ? 'In your style, from {n} edit' : 'In your style, from {n} edits', { n: advice.style_edits })}</small>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows="3" aria-label={t('Message')} />
      {pay.row}
      <p className="muted">{advice.reason}</p>
      {advice.confidence && (
        <div className="plan">
          {advice.amount != null && <span><Say text="Ask for {amount}" amount={<strong>{rupees(advice.amount)}</strong>} /></span>}
          {advice.follow_up_date && <span><Say text="Check again {date}" date={<strong>{formatDate(advice.follow_up_date)}</strong>} /></span>}
          <span><Say text="Confidence {level}" level={<strong>{t(advice.confidence)}</strong>} /> · {basisText(advice.basis)}</span>
        </div>
      )}
      {advice.evidence.length > 0 && (
        <div className="evidence">
          <small className="label">{t('Why Recall knows this · exact past events')}</small>
          {advice.evidence.map((e, i) => (
            <p key={i}>
              {e.date && <time>{formatDate(e.date)}</time>}
              {e.text}
            </p>
          ))}
        </div>
      )}
      {advice.shop_evidence?.length > 0 && (
        <div className="evidence">
          <small className="label">{t('What works in your shop · no names')}</small>
          {advice.shop_evidence.slice(0, 3).map((e, i) => <p key={i}>{e}</p>)}
        </div>
      )}
      <div className="actions">
        <button className="primary" onClick={copy}>{t('Copy')}</button>
        <a className="secondary" href={`https://wa.me/${whatsapp(phone)}?text=${encodeURIComponent(pay.add(text))}`} target="_blank" rel="noreferrer">
          {t('Open in WhatsApp')}
        </a>
        <a className="secondary" href={mailto}>{t('Open in email')}</a>
        <button className="secondary" onClick={sent}>{t('Mark as sent')}</button>
        <button className="secondary" onClick={dismiss} title={t('Does not send anything. Records that you did not use this suggestion.')}>{t('Dismiss')}</button>
        <small>{note}</small>
      </div>
    </section>
  )
}

function Evolution({ customer }) {
  const steps = stages(customer, today)
  if (steps.length <= 1) return null
  return (
    <section className="panel">
      <h3>{t('Memory evolution')}</h3>
      <p className="muted">{t('How Recall’s understanding of {name} has grown — one stage per real event.', { name: customer.name })}</p>
      <ol className="evo">
        {steps.map((s, i) => (
          <li key={i}>
            <span className="date">{formatDate(s.date)}</span>
            <strong>{s.label}</strong>
            <p>{s.learned}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function WhatIf({ customer }) {
  const options = whatIf(customer)
  const works = worksFor(customer)
  const anyTried = options.some((o) => o.tried > 0)
  if (!anyTried && works.length === 0) return null
  return (
    <section className="panel">
      <h3>{t('What-if: which ask fits this customer?')}</h3>
      <p className="muted">{t('Counted from their own history — never a predicted probability.')}</p>
      <div className="whatif">
        {options.map((o) => (
          <div className={'whatif-option ' + (o.worked > 0 ? 'won' : o.tried > 0 ? 'lost' : 'none')} key={o.label}>
            <strong>{t(o.label)}</strong>
            <span className="score">{o.worked} <small>{t('of {n} tries led to payment', { n: o.tried || 0 })}</small></span>
            {o.examples.length === 0 && <small className="muted">{t('Not tried on this customer yet')}</small>}
            {o.examples.map((e, i) => (
              <small key={i} className="muted">
                {formatDate(e.date)} · {t(e.strategy)} · {e.outcome === 'win' ? t('worked') : e.outcome === 'loss' ? t('no payment') : t('waiting')}
              </small>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

function Score({ customer }) {
  const { score, band, reasons, escalate, note } = behaviourScore(customer, today)
  return (
    <section className={'panel score ' + band.tone}>
      <div className="score-head">
        <div>
          <small className="label">{t('Payment behaviour')}</small>
          <strong className="big">{score}<span>/100</span></strong>
        </div>
        <span className={'tag ' + band.tone}>{band.label}</span>
      </div>
      <ul className="reasons">
        {reasons.map((r, i) => <li key={i}>{r}</li>)}
      </ul>
      {note && <p className="muted">{note}</p>}
      {escalate && (
        <p className="escalate"><AlertTriangle size={14} />{' '}{t('Owner review suggested: commitments keep failing without any partial payment or reply.')}</p>
      )}
      <small className="muted disclaimer">{t('Illustrative demo score, not a validated credit-risk score.')}</small>
    </section>
  )
}
