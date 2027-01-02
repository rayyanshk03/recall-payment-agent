// The daily round: Recall goes through every open bill, decides, drafts, and waits for the owner's yes.
import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Check, Play } from 'lucide-react'
import { approachOf, asking, callScript, formatDate, openInvoice, rupees } from './advice.js'
import { post } from './api.js'
import { entry } from './pay.js'
import { usePayLink } from './PayLink.jsx'
import { tidyPhone, whatsapp } from './people.js'
import { askLabel, planRound } from './round.js'
import { adviseWithShop } from './lessons.js'
import { fromShop, isOverdue, owed, today } from './store.js'
import { lang, t } from './i18n.js'

const ACTIONS = {
  send: { label: 'Message' },
  call: { label: 'Call' },
  visit: { label: 'Go in person' },
  wait: { label: 'Leave alone' },
}
const PACE = 420 // ms on each customer when no server is doing the thinking
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function draft(customer, customers, live) {
  if (live) {
    try {
      const advice = await post('advice', { customer, bills: asking(customer, today).bills.map((b) => b.id), today, use_memory: true, lang, ...fromShop() }, 120000)
      return { ...advice, source: advice.source === 'reflect' ? 'Hindsight' : 'Hindsight + Groq' }
    } catch {
      /* fall through to the rules */
    }
  }
  return { ...adviseWithShop(customer, customers, today), source: t('Fixed rules') }
}

export default function Round({ customers, backend, round, setRound, onRecord, onEdit, onOpen }) {
  const still = useReducedMotion()
  const [current, setCurrent] = useState(null)
  const [lane, setLane] = useState('send')
  const running = useRef(false)
  useEffect(() => () => { running.current = false }, [])

  const start = async () => {
    running.current = true
    // Two drafts are written at a time: faster than one by one, without tripping Groq's per-minute limit.
    const writers = [Promise.resolve(), Promise.resolve()]
    let next = 0
    const write = (customer) => {
      const turn = next++ % writers.length
      writers[turn] = writers[turn].then(() => (running.current ? draft(customer, customers, backend.memory) : null))
      return writers[turn]
    }
    const plan = planRound(customers, today).map((item) => ({
      ...item,
      writing: ['send', 'call'].includes(item.decision.action) ? write(item.customer) : null,
    }))
    const items = []
    for (const { writing, ...item } of plan) {
      setCurrent(item.customer)
      const [advice] = await Promise.all([writing, pause(still ? 0 : PACE)])
      if (!running.current) return
      items.push({ ...item, advice })
      setRound({ items: [...items], total: plan.length })
    }
    running.current = false
    setCurrent(null)
  }

  const approve = (item, text, extra = '') => {
    const { customer, advice, decision } = item
    const call = decision.action === 'call'
    if (!call) onEdit(advice.message, text)
    const said = callScript(text) ?? text
    onRecord(customer.id, { date: today, type: 'message', invoice_id: openInvoice(customer).id, text: entry(`${call ? 'Called' : 'Sent'}: ${said}`, extra), strategy: approachOf(advice) })
    setRound((r) => ({ ...r, items: r.items.map((i) => (i.customer.id === customer.id ? { ...i, done: true } : i)) }))
  }

  const overdue = customers.filter(isOverdue).length
  const items = round?.items ?? []
  const finished = round && !current
  const of = (action) => items.filter((i) => i.decision.action === action)

  return (
    <>
      <header className="title">
        <div>
          <h2>{t('Daily round')}</h2>
          <p className="muted">{t('Recall goes through every open bill, decides what to do, and writes the message. You say yes or no.')}</p>
        </div>
      </header>

      <section className="round-stage">
        <div className="round-copy" aria-live="polite">
          {current ? (
            <motion.div key={current.id} initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.25 }}>
              <span>{t('Remembering')}</span>
              <strong>{current.name}</strong>
              <p>{t('{n} past interactions, {amount} open', { n: current.events.length, amount: rupees(owed(current)) })}</p>
            </motion.div>
          ) : finished ? (
            <div>
              {/* A small shop often has nobody to leave out, so there is nothing to compare. */}
              <strong>{of('send').length < overdue ? t('{a} reminders became {b} messages', { a: overdue, b: of('send').length }) : !of('send').length ? t('Nobody to chase today') : t(of('send').length === 1 ? '{n} message ready' : '{n} messages ready', { n: of('send').length })}</strong>
              {of('send').length < overdue ? <p>{t('A reminder app would text all {n} overdue customers the same line.', { n: overdue })}</p> : of('send').length > 0 && <p>{t('Read each one before you send it.')}</p>}
              <button className="secondary" onClick={start}>{t('Run it again')}</button>
            </div>
          ) : (
            <div>
              <strong>{t('{n} customers to think about', { n: planRound(customers, today).length })}</strong>
              <button className="go" onClick={start}><Play size={20} />{' '}{t('Start today’s round')}</button>
            </div>
          )}
        </div>
        {current && <div className="round-track" role="progressbar" aria-label={t('Bills decided')} aria-valuemin={0} aria-valuemax={round?.total ?? 0} aria-valuenow={items.length}><i style={{ width: `${round ? (items.length / round.total) * 100 : 0}%` }} /></div>}
      </section>

      {finished && (
        <>
          <div className="lane-tabs" role="tablist" aria-label={t('What to do')}>
            {Object.entries(ACTIONS).map(([action, { label }]) => (
              <button key={action} role="tab" aria-selected={lane === action} className={`${action}${lane === action ? ' on' : ''}`} onClick={() => setLane(action)}>
                <b>{of(action).length}</b>{t(label)}
              </button>
            ))}
          </div>
          <div className="lane" key={lane} role="tabpanel">
            {of(lane).length === 0 && <p className="muted">{t('Nobody here today.')}</p>}
            {of(lane).map((item) => <Card key={item.customer.id} item={item} onApprove={(text, extra) => approve(item, text, extra)} onOpen={() => onOpen(item.customer.id)} />)}
          </div>
        </>
      )}
    </>
  )
}

function Card({ item, onApprove, onOpen }) {
  const { customer, decision, advice, done } = item
  const [text, setText] = useState(advice?.message ?? '')
  const phone = (customer.phone ?? '').replace(/\D/g, '')
  const pay = usePayLink(customer, advice)
  return (
    <motion.article className={done ? 'done' : ''} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
      <button className="lane-name" onClick={onOpen}>
        <strong>{customer.name}</strong>
        <small>{askLabel(customer, today)}</small>
      </button>
      <div>
        <h3>{advice?.title ?? decision.reason}</h3>
        {advice && (done || decision.action === 'call' ? <blockquote>{text}</blockquote> : <textarea className="draft" value={text} maxLength="480" onChange={(e) => setText(e.target.value)} aria-label={t('Message to {name}', { name: customer.name })} />)}
        {advice && !done && decision.action !== 'call' && pay.row}
        {advice && <p>{advice.reason}</p>}
        {decision.because && !advice && <p>{formatDate(decision.because.date)}: {decision.because.text}</p>}
        {decision.until && <p className="until">{t('Next look: {date}', { date: formatDate(decision.until) })}</p>}
      {advice && (done ? (
        <p className="approved"><Check size={16} /> {t(decision.action === 'call' ? 'Call recorded. Recall will learn from what happens next.' : 'Recorded as sent. Recall will learn from what happens next.')}</p>
      ) : decision.action === 'call' ? (
        <div className="lane-actions">
          {phone && <a className="secondary" href={`tel:${tidyPhone(customer.phone)}`}>{t('Dial')}</a>}
          <button className="primary" onClick={() => onApprove(text)}>{t('I called')}</button>
        </div>
      ) : (
        <div className="lane-actions">
          <a className="primary" href={`https://wa.me/${whatsapp(phone)}?text=${encodeURIComponent(pay.add(text))}`} target="_blank" rel="noreferrer" onClick={() => onApprove(text, pay.note)}>{t('Approve in WhatsApp')}</a>
          <small>{advice.style_edits ? t(advice.style_edits === 1 ? 'In your style, from {n} edit' : 'In your style, from {n} edits', { n: advice.style_edits }) : advice.source}</small>
        </div>
      ))}
      </div>
    </motion.article>
  )
}

// WhatsApp needs the country code; ten digits alone means an Indian mobile.
