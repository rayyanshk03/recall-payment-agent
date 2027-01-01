import { useState } from 'react'
import Contacts from './Contacts.jsx'
import Import from './Import.jsx'
import { canPickContacts, readRows } from './people.js'
import { findSame } from './ledger.js'
import { openInvoice, balance, formatDate, rupees } from './advice.js'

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
    setNotice(`${preview.length} customer${preview.length === 1 ? '' : 's'} added.`)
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
        <h2>Add customer</h2>
        <div className="segment" role="group" aria-label="How to add">
          {Object.entries(WAYS).map(([id, label]) => <button key={id} className={way === id ? 'on' : ''} aria-pressed={way === id} onClick={() => setWay(id)}>{label}</button>)}
        </div>
      </header>
      {way === 'chat' && <Import customers={customers} backend={backend} onSave={onImport} />}
      {way === 'contacts' && <Contacts customers={customers} onAdd={onAdd} onDone={onOpen} />}
      {way === 'form' && <form className="panel form full" onSubmit={submit} onChange={() => setTwin(null)}>
        <h3>New customer</h3>
        <label>Customer name<input name="name" required pattern=".*\S.*" /></label>
        <label>Business name<input name="business" required pattern=".*\S.*" /></label>
        <label>WhatsApp number (optional)<input name="phone" type="tel" pattern="[0-9+ \-]{10,16}" /></label>
        <label>Amount due (₹)<input name="amount" type="number" min="1" required /></label>
        <label>Due date<input name="dueDate" type="date" required /></label>
        {twin && (
          <p className="twin" role="alert">
            {twin.business} ({twin.name}) is already in your shop{openInvoice(twin) ? ` and owes ${rupees(balance(openInvoice(twin)))}` : ''}. Is this someone new?
          </p>
        )}
        <div className="actions">
          {twin && <button type="button" className="primary" onClick={() => onOpen(twin.id)}>Open the one I have</button>}
          <button className={twin ? 'secondary' : 'primary'}>{twin ? 'Add anyway' : 'Add'}</button>
          <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
        </div>
      </form>}

      {way === 'csv' && <section className="panel form full">
        <h3>Import a CSV</h3>
        <p className="muted">Columns: <code>name, business, amount, due_date</code> and <code>phone</code> if you have it. One customer per row, dates like 20/12/2026.</p>
        <label>Pick a file<input type="file" accept=".csv,text/csv" onChange={onFile} /></label>
        <label>Or paste the CSV<textarea rows="5" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={SAMPLE} /></label>
        {csv.trim() && missing.length > 0 && <p role="alert">The first row must name the columns. Missing: {missing.join(', ')}.</p>}
        {problems.length > 0 && (
          <div className="twin" role="alert">
            {problems.length} {problems.length === 1 ? 'row' : 'rows'} cannot be added:
            {problems.slice(0, 5).map((p) => <p key={p.line}>Row {p.line}{p.name && ` (${p.name})`}: {p.wrong}</p>)}
            {problems.length > 5 && <p>and {problems.length - 5} more</p>}
          </div>
        )}
        {twins.length > 0 && (
          <label className="twin"><input type="checkbox" checked={keepTwins} onChange={(e) => setKeepTwins(e.target.checked)} />
            {twins.length} {twins.length === 1 ? 'row looks' : 'rows look'} like a customer you already have, so {twins.length === 1 ? 'it is' : 'they are'} left out. Tick to add {twins.length === 1 ? 'it' : 'them'} anyway.
          </label>
        )}
        {preview.length > 0 && (
          <>
            <p className="muted">Ready to add {preview.length} customer{preview.length === 1 ? '' : 's'}:</p>
            <ul className="csv-preview">
              {preview.slice(0, 5).map((r, i) => (
                <li key={i}>{r.name} ({r.business}) — ₹{r.amount.toLocaleString('en-IN')} due {formatDate(r.dueDate)}</li>
              ))}
              {preview.length > 5 && <li className="muted">and {preview.length - 5} more…</li>}
            </ul>
            <div className="actions">
              <button type="button" className="primary" onClick={importAll}>Import {preview.length}</button>
              <button type="button" className="secondary" onClick={() => setCsv('')}>Clear</button>
            </div>
          </>
        )}
        {notice && <small role="status">{notice}</small>}
      </section>}
    </>
  )
}
