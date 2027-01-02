// What the customer said, typed or pasted: a WhatsApp reply or a whole email. Recall suggests, the owner saves.
import { useEffect, useRef, useState } from 'react'
import { formatDate, rupees } from './advice.js'
import { post } from './api.js'
import { LONGEST, accepted, byRules, hideNumbers, ownWords, savedBefore, sentOn, suggest } from './letter.js'
import { currentPromise } from './promises.js'
import { today } from './store.js'
import { t } from './i18n.js'

const KINDS = { reply: 'Reply', promise: 'Promise', broken_promise: 'Missed promise', payment: 'Payment' }
const NOTE = 450 // the longest note one event can hold

async function readLetter(text, written, ai) {
  if (ai) {
    try {
      return { ...(await post('letter', { written, text }, 90000)), by: t('Read by Groq') }
    } catch {
      /* fall through to the phrase list */
    }
  }
  return { ...byRules(text, written), by: t(ai ? 'The AI did not answer, so this used a fixed phrase list' : 'Read with a fixed phrase list, not AI') }
}

function Row({ row, before, onChange }) {
  const field = { promise: { type: 'date', min: row.event?.date, 'aria-label': t('Promised date') }, payment: { type: 'number', min: 1, step: 'any', 'aria-label': t('Amount paid') }, phone: { type: 'tel', pattern: '[0-9+ \\-]{10,16}', 'aria-label': t('New number') } }[row.kind]
    ?? { maxLength: row.kind === 'name' ? 80 : 120, pattern: '.*\\S.*', 'aria-label': row.label }
  return (
    <li className={`${row.kind}${row.on ? '' : ' off'}`}>
      <label>
        <input type="checkbox" checked={row.on} onChange={() => onChange({ on: !row.on })} />
        <b>{row.label ?? t(KINDS[row.kind])}</b>
        <span>{row.text}</span>
      </label>
      {row.kind !== 'reply' && <input {...field} value={row.value} required={row.on} disabled={!row.on} onChange={(e) => onChange({ value: e.target.value })} />}
      {row.kind === 'payment' && <small>{t('They say they paid. Tick this once you see the money.')}</small>}
      {row.kind === 'promise' && before?.promise_date && before.promise_date !== row.value && <small>{t(row.event.date < before.date ? 'Written before they promised {date}, so that day still counts.' : 'Replaces {date}, which stays in the history.', { date: formatDate(before.promise_date) })}</small>}
    </li>
  )
}

export default function Reply({ customer, invoiceId, onAdd, onDetails, ai, start = '', onDone }) {
  const [hint, setHint] = useState('')
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState(null) // what was found, waiting for the owner
  const [type, setType] = useState('reply')
  const [text, setText] = useState(start)
  const [written, setWritten] = useState(() => sentOn(start, today) ?? today)
  const [amount, setAmount] = useState('')
  const [due, setDue] = useState('')
  const paying = type === 'payment'
  const promising = type === 'promise'
  const long = text.trim().length > NOTE
  const ready = !long && written && (paying ? Number(amount) > 0 : text.trim() !== '' && (!promising || due !== ''))
  const before = currentPromise(customer, today)

  const clear = () => {
    setRows(null)
    setText('')
    setAmount('')
    setDue('')
    setWritten(today)
    setHint('')
  }
  const typed = (value) => {
    setText(value)
    setHint('')
    setWritten(sentOn(value, today) ?? written)
  }
  const read = async () => {
    setBusy(true)
    setHint(t('Reading…'))
    const words = ownWords(text)
    const { by, ...found } = await readLetter(hideNumbers(words), written, ai)
    const list = suggest(found, { customer, text: words, saved: (e) => savedBefore(customer, e) })
    setBusy(false)
    if (!list.length) return setHint(t('Nothing new found: no promise, payment, reason or changed details. You can choose the type yourself.'))
    setHint(by)
    setRows(list)
  }

  // Came in from WhatsApp with its customer already chosen, so it is read straight away.
  const started = useRef(false)
  useEffect(() => {
    if (!start || started.current) return
    started.current = true
    read()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const save = (e) => {
    e.preventDefault()
    const { events, set } = accepted(rows, { invoiceId, movedFrom: before && written >= before.date ? before.promise_date : undefined })
    if (Object.keys(set).length) onDetails(set)
    if (events.length) onAdd(events)
    if (onDone) return onDone()
    clear()
    setHint(t('Saved.'))
  }
  const submit = (e) => {
    e.preventDefault()
    if (!ready) return
    const note = paying ? [`Paid ${rupees(Number(amount))}.`, text.trim()].join(' ').trim() : text.trim()
    onAdd({ date: written, type, invoice_id: invoiceId, text: note, ...(paying && { amount: Number(amount) }), ...(promising && { promise_date: due }) })
    if (onDone) return onDone()
    clear()
    setHint(t('Saved.'))
  }

  const kept = rows?.filter((r) => r.on).length
  if (rows)
    return (
      <form className="panel reply-box" onSubmit={save}>
        <h3>{t('Is this right?')}</h3>
        <ul className="reply-found">
          {rows.map((row, i) => <Row key={i} row={row} before={before} onChange={(next) => setRows((all) => all.map((r, n) => (n === i ? { ...r, ...next } : r)))} />)}
        </ul>
        <div className="actions">
          <button className="primary" disabled={!kept}>{t('Save {n}', { n: kept || '' })}</button>
          <button type="button" className="secondary" onClick={() => { setRows(null); setHint('') }}>{t('Back')}</button>
          <small role="status">{hint}. {t('Nothing is saved yet.')}</small>
        </div>
      </form>
    )

  return (
    <form className="panel reply-box" onSubmit={submit}>
      <h3>{t('What did they say?')}</h3>
      <textarea value={text} onChange={(e) => typed(e.target.value)} maxLength={LONGEST} rows="3" placeholder={t('Paste their email or WhatsApp reply, e.g. kal pakka bhej dunga')} aria-label={t('What they said')} />
      <div className="reply-line">
        <button type="button" className="primary" onClick={read} disabled={!text.trim() || !written || busy}>{t('Read it')}</button>
        <label>{t('Written on')}{' '}<input type="date" max={today} value={written} onChange={(e) => setWritten(e.target.value)} /></label>
      </div>
      <small role="status">{hint || t(ai ? 'The text goes to Groq to be read, without phone numbers. Nothing is saved until you confirm.' : 'Nothing is saved until you confirm.')}</small>
      <div className="fields">
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label={t('Type')}>
          {Object.keys(KINDS).map((k) => <option key={k} value={k}>{t(KINDS[k])}</option>)}
        </select>
        {paying && <input className="amount" type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t('Amount ₹')} aria-label={t('Amount paid')} />}
        {promising && <input type="date" min={written} value={due} onChange={(e) => setDue(e.target.value)} aria-label={t('Promised date')} />}
        <button className="secondary" disabled={!ready || busy}>{t('Save as written')}</button>
      </div>
      {long && <small>{t('Too long to save as written. Press Read it, or shorten it to {n} letters.', { n: NOTE })}</small>}
    </form>
  )
}
