// The owner ticks people in the phone's own list, then says what each one owes.
import { useState } from 'react'
import { findSame } from './ledger.js'
import { pickContacts } from './people.js'
import { t } from './i18n.js'

export default function Contacts({ customers, onAdd, onDone }) {
  const [people, setPeople] = useState([])
  const [note, setNote] = useState('')

  const pick = async () => {
    setNote('')
    try {
      const picked = await pickContacts()
      setPeople((old) => [
        ...old,
        ...picked.map(({ name, phones }) => ({ key: crypto.randomUUID(), name, phones, phone: phones[0] ?? '', amount: '', dueDate: '' }))
          .filter((p) => !old.some((o) => o.name === p.name && o.phone === p.phone)),
      ])
    } catch (error) {
      if (error.name !== 'AbortError') setNote(t('Your contacts could not be opened. Try again, or type the customer in.'))
    }
  }
  const set = (key, change) => setPeople((list) => list.map((p) => (p.key === key ? { ...p, ...change } : p)))
  const save = (e) => {
    e.preventDefault()
    const ids = people.map((p) => onAdd({ name: p.name.trim(), business: p.name.trim(), phone: p.phone, amount: Number(p.amount), dueDate: p.dueDate }))
    onDone(ids.length === 1 ? ids[0] : 'list')
  }

  if (!people.length)
    return (
      <section className="drop">
        <h3>{t('Pick from your contacts')}</h3>
        <p>{t('Your phone shows its own list. Recall gets only the people you tick, with their name and number.')}</p>
        <div className="actions"><button className="primary" onClick={pick}>{t('Choose people')}</button></div>
        {note && <p role="alert">{note}</p>}
      </section>
    )
  return (
    <form className="panel form full" onSubmit={save}>
      <h3>{t('What do they owe?')}</h3>
      {people.map((p) => {
        const twin = findSame(customers, { name: p.name, business: p.name, phone: p.phone })
        return (
          <fieldset className="person" key={p.key}>
            <legend>{p.name || p.phone}</legend>
            <label>{t('Name')}<input required maxLength="80" pattern=".*\S.*" value={p.name} onChange={(e) => set(p.key, { name: e.target.value })} /></label>
            {p.phones.length > 1
              ? <label>{t('WhatsApp number')}<select value={p.phone} onChange={(e) => set(p.key, { phone: e.target.value })}>{p.phones.map((n) => <option key={n}>{n}</option>)}</select></label>
              : <p>{p.phone || t('No number saved for this contact')}</p>}
            <label>{t('Amount due (₹)')}<input type="number" inputMode="decimal" min="1" step="any" required value={p.amount} onChange={(e) => set(p.key, { amount: e.target.value })} /></label>
            <label>{t('Due date')}<input type="date" required value={p.dueDate} onChange={(e) => set(p.key, { dueDate: e.target.value })} /></label>
            {twin && <p className="twin" role="alert">{t('{shop} is already in your shop. Leave this one out if it is the same person.', { shop: twin.business })}</p>}
            <button type="button" className="secondary" onClick={() => setPeople((list) => list.filter((x) => x.key !== p.key))}>{t('Leave out')}</button>
          </fieldset>
        )
      })}
      {note && <p role="alert">{note}</p>}
      <div className="actions">
        <button className="primary">{t(people.length === 1 ? 'Add {n} customer' : 'Add {n} customers', { n: people.length })}</button>
        <button type="button" className="secondary" onClick={pick}>{t('Choose more people')}</button>
      </div>
    </form>
  )
}
