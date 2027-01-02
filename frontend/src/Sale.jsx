// A sale on credit in one line: "Ramesh 500 kal". Recall fills in the rest, the owner checks it and saves.
import { useRef, useState } from 'react'
import { formatDate, rupees } from './advice.js'
import { addDays } from './round.js'
import { readSale, usualDays } from './sale.js'
import { owed, today } from './store.js'
import { t } from './i18n.js'
import { Say } from './Say.jsx'

const NEW = 'new'

export default function Sale({ customers, onSale, onOpen }) {
  const [line, setLine] = useState('')
  const [fixed, setFixed] = useState({}) // what the owner corrected by hand, for this line only
  const [saved, setSaved] = useState(null)
  const input = useRef(null)

  const read = readSale(line, customers, today)
  const who = fixed.who ?? (read.sure ? read.matches[0].id : read.name && !read.matches.length ? NEW : '')
  const customer = customers.find((c) => c.id === who)
  const days = usualDays(customer)
  const amount = fixed.amount ?? read.amount ?? ''
  const dueDate = fixed.dueDate ?? (read.dueDate || addDays(today, days))
  const isNew = who === NEW
  const ready = (customer || (isNew && read.name)) && Number(amount) > 0 && dueDate
  const fix = (change) => setFixed((old) => ({ ...old, ...change }))

  const type = (text) => {
    setLine(text)
    setFixed({})
    setSaved(null)
  }
  const save = (e) => {
    e.preventDefault()
    if (!ready) return
    const sale = { customer, name: read.name, phone: read.phone, amount: Number(amount), dueDate, item: read.item }
    const { id, undo } = onSale(sale)
    type('')
    setSaved({ id, undo, name: customer?.name ?? read.name, amount: sale.amount, dueDate, total: (customer ? owed(customer) : 0) + sale.amount })
    input.current?.focus()
  }
  const undo = () => {
    saved.undo()
    setSaved(null)
    input.current?.focus()
  }

  return (
    <form className="sale" onSubmit={save}>
      <label className="sale-line">
        <strong>{t('Sold on credit?')}</strong>
        <input ref={input} value={line} onChange={(e) => type(e.target.value)} maxLength="160" placeholder={t('Ramesh 500 kal')} autoComplete="off" autoCapitalize="words" autoCorrect="off" spellCheck="false" enterKeyHint="done" />
      </label>

      {!line.trim() && !saved && <small>{t('Type who, how much and the day they will pay.')}</small>}

      {line.trim() && (
        <div className="sale-check">
          <div className="sale-who" role="group" aria-label={t('Customer')}>
            {!read.name && <p>{t('Whose bill is this? Type a name.')}</p>}
            {read.name && !who && <p>{t('Which one?')}</p>}
            {read.matches.map((c) => (
              <button type="button" key={c.id} aria-pressed={who === c.id} onClick={() => fix({ who: c.id })}>
                <b>{c.name}</b>
                <small>{[c.business !== c.name && c.business, owed(c) > 0 ? t('owes {amount}', { amount: rupees(owed(c)) }) : t('owes nothing')].filter(Boolean).join(' · ')}</small>
              </button>
            ))}
            {read.name && (
              <button type="button" aria-pressed={isNew} onClick={() => fix({ who: NEW })}>
                <b>{read.name}</b>
                <small>{[t('New customer'), read.phone].filter(Boolean).join(' · ')}</small>
              </button>
            )}
          </div>
          <label>{t('Amount (₹)')}<input type="number" inputMode="decimal" min="1" step="any" value={amount} onChange={(e) => fix({ amount: e.target.value })} /></label>
          <label>{t('Due date')}<input type="date" value={dueDate} onChange={(e) => fix({ dueDate: e.target.value })} /></label>
          <button className="primary" disabled={!ready}>{t('Save')}</button>
          {ready && dueDate < today && <small role="status">{t('That day has passed, so this bill is already late.')}</small>}
          {(read.item || (!read.dueDate && !fixed.dueDate)) && (
            <small>{[read.item && t('For: {item}.', { item: read.item }), !read.dueDate && !fixed.dueDate && t(days === 1 ? 'No day typed, so {n} day from today.' : 'No day typed, so {n} days from today.', { n: days })].filter(Boolean).join(' ')}</small>
          )}
        </div>
      )}

      {saved && (
        <p className="sale-saved" role="status">
          <span><Say text="Saved. {name} pays {amount} by {date}, and owes {total} in all." name={<b>{saved.name}</b>} amount={rupees(saved.amount)} date={formatDate(saved.dueDate)} total={<b>{rupees(saved.total)}</b>} /></span>
          <button type="button" className="secondary" onClick={undo}>{t('Undo')}</button>
          <button type="button" className="secondary" onClick={() => onOpen(saved.id)}>{t('Open')}</button>
        </p>
      )}
    </form>
  )
}
