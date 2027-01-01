import { useState } from 'react'
import Contacts from './Contacts.jsx'
import Import from './Import.jsx'
import { canPickContacts, readRows } from './people.js'
import { findSame } from './ledger.js'
import { openInvoice, balance, formatDate, rupees } from './advice.js'
import { t } from './i18n.js'
import { Say } from './Say.jsx'

const SAMPLE = `name,business,amount,due_date
Priya,Priya Textiles,25000,10/12/2026
Arun,Arun Hardware,8000,20/12/2026`

const WAYS = { chat: 'WhatsApp chat', form: 'Type it in', ...(canPickContacts() && { contacts: 'Phone contacts' }), csv: 'CSV file' }

export default function AddCustomer({ customers, backend, onImport, onAdd, onOpen, onCancel }) {
  const [way, setWay] = useState('chat')
  const [csv, setCsv] = useState('')
  const [notice, setNotice] = useState('')
  const [twin, setTwin] = useState(null) // a customer already in the shop who looks the same
  const [keepTwins, setKeepTwins] = useState(false)
  const { rows, problems, missing } = readRows(csv)
  const twins = rows.filter((r, i) => findSame(customers, r) || findSame(rows.slice(0, i), r))
  const preview = keepTwins ? rows : rows.filter((r) => !twins.includes(r))

  const submit = (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const found = findSame(customers, f)
    if (found && found.id !== twin?.id) return setTwin(found) // ask once; pressing Add again means yes
    onOpen(onAdd({ name: f.name.trim(), business: f.business.trim(), phone: f.phone.trim(), amount: Number(f.amount), dueDate: f.dueDate }))
  }

  const importAll = () => {
    for (const row of preview) onAdd(row)
    setNotice(t(preview.length === 1 ? '{n} customer added.' : '{n} customers added.', { n: preview.length }))
    setCsv('')
  }

  const onFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setCsv(String(reader.result || ''))
    reader.readAsText(file)
  }

  return (
    <>
      <header className="title">
        <h2>{t('Add customer')}</h2>
        <div className="segment" role="group" aria-label={t('How to add')}>
          {Object.entries(WAYS).map(([id, label]) => <button key={id} className={way === id ? 'on' : ''} aria-pressed={way === id} onClick={() => setWay(id)}>{t(label)}</button>)}
        </div>
      </header>
      {way === 'chat' && <Import customers={customers} backend={backend} onSave={onImport} />}
      {way === 'contacts' && <Contacts customers={customers} onAdd={onAdd} onDone={onOpen} />}
      {way === 'form' && <form className="panel form full" onSubmit={submit} onChange={() => setTwin(null)}>
        <h3>{t('New customer')}</h3>
        <label>{t('Customer name')}<input name="name" required pattern=".*\S.*" /></label>
        <label>{t('Business name')}<input name="business" required pattern=".*\S.*" /></label>
        <label>{t('WhatsApp number (optional)')}<input name="phone" type="tel" pattern="[0-9+ \-]{10,16}" /></label>
        <label>{t('Amount due (₹)')}<input name="amount" type="number" min="1" required /></label>
        <label>{t('Due date')}<input name="dueDate" type="date" required /></label>
        {twin && (
          <p className="twin" role="alert">
            {t(openInvoice(twin) ? '{shop} ({name}) is already in your shop and owes {amount}. Is this someone new?' : '{shop} ({name}) is already in your shop. Is this someone new?', { shop: twin.business, name: twin.name, amount: openInvoice(twin) && rupees(balance(openInvoice(twin))) })}
          </p>
        )}
        <div className="actions">
          {twin && <button type="button" className="primary" onClick={() => onOpen(twin.id)}>{t('Open the one I have')}</button>}
          <button className={twin ? 'secondary' : 'primary'}>{twin ? t('Add anyway') : t('Add')}</button>
          <button type="button" className="secondary" onClick={onCancel}>{t('Cancel')}</button>
        </div>
      </form>}

      {way === 'csv' && <section className="panel form full">
        <h3>{t('Import a CSV')}</h3>
        <p className="muted"><Say text="Columns: {columns} and {phone} if you have it. One customer per row, dates like 20/12/2026." columns={<code>name, business, amount, due_date</code>} phone={<code>phone</code>} /></p>
        <label>{t('Pick a file')}<input type="file" accept=".csv,text/csv" onChange={onFile} /></label>
        <label>{t('Or paste the CSV')}<textarea rows="5" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={SAMPLE} /></label>
        {csv.trim() && missing.length > 0 && <p role="alert">{t('The first row must name the columns. Missing: {names}.', { names: missing.join(', ') })}</p>}
        {problems.length > 0 && (
          <div className="twin" role="alert">
            {t(problems.length === 1 ? '{n} row cannot be added:' : '{n} rows cannot be added:', { n: problems.length })}
            {problems.slice(0, 5).map((p) => <p key={p.line}>{t('Row {n}', { n: p.line })}{p.name && ` (${p.name})`}: {p.wrong}</p>)}
            {problems.length > 5 && <p>{t('and {n} more', { n: problems.length - 5 })}</p>}
          </div>
        )}
        {twins.length > 0 && (
          <label className="twin"><input type="checkbox" checked={keepTwins} onChange={(e) => setKeepTwins(e.target.checked)} />
            {t(twins.length === 1 ? '{n} row looks like a customer you already have, so it is left out. Tick to add it anyway.' : '{n} rows look like a customer you already have, so they are left out. Tick to add them anyway.', { n: twins.length })}
          </label>
        )}
        {preview.length > 0 && (
          <>
            <p className="muted">{t(preview.length === 1 ? 'Ready to add {n} customer:' : 'Ready to add {n} customers:', { n: preview.length })}</p>
            <ul className="csv-preview">
              {preview.slice(0, 5).map((r, i) => (
                <li key={i}>{r.name} ({r.business}) — {t('{amount} due {date}', { amount: rupees(r.amount), date: formatDate(r.dueDate) })}</li>
              ))}
              {preview.length > 5 && <li className="muted">{t('and {n} more', { n: preview.length - 5 })}</li>}
            </ul>
            <div className="actions">
              <button type="button" className="primary" onClick={importAll}>{t('Import {n}', { n: preview.length })}</button>
              <button type="button" className="secondary" onClick={() => setCsv('')}>{t('Clear')}</button>
            </div>
          </>
        )}
        {notice && <small role="status">{notice}</small>}
      </section>}
    </>
  )
}
