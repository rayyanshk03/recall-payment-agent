// A chat or a message from WhatsApp. A chat knows who wrote it; for one message Recall has to ask.
import { useState } from 'react'
import { ClipboardPaste } from 'lucide-react'
import { openInvoice, rupees } from './advice.js'
import Import from './Import.jsx'
import Reply from './Reply.jsx'
import { LONGEST } from './letter.js'
import { withYear } from './share.js'
import { owed, today } from './store.js'
import { parseChat } from './whatsapp.js'
import { t } from './i18n.js'

// Where the browser does not allow reading the clipboard, the next page has a box to paste in.
export function Paste({ onPaste }) {
  const paste = async () => {
    let text = ''
    try {
      text = await navigator.clipboard.readText()
    } catch {
      /* not allowed */
    }
    onPaste(text.trim())
  }
  return <button className="paste-in" onClick={paste}><ClipboardPaste size={22} /><span><strong>{t('Paste a WhatsApp reply')}</strong><small>{t('Copy their message in WhatsApp first.')}</small></span></button>
}

// Whoever was asked last is the likeliest to be answering.
const asked = (c) => c.events.reduce((last, e) => (e.type === 'message' && e.date > last ? e.date : last), '')

export default function Shared({ shared, customers, backend, onImport, onAdd, onDetails, onOpen, onCancel }) {
  const [text, setText] = useState(shared.text)
  const [find, setFind] = useState('')
  const [who, setWho] = useState(null)
  const dated = withYear(text, today)
  const owing = customers.filter(openInvoice).sort((a, b) => asked(b).localeCompare(asked(a)) || a.name.localeCompare(b.name))
  const shown = owing.filter((c) => `${c.name} ${c.business}`.toLowerCase().includes(find.trim().toLowerCase()))
  const customer = customers.find((c) => c.id === who)

  const title = (
    <header className="title">
      <h2>{t('From WhatsApp')}</h2>
      <button className="secondary" onClick={onCancel}>{t('Cancel')}</button>
    </header>
  )
  if (parseChat(dated).length) return <>{title}<Import customers={customers} backend={backend} onSave={onImport} start={{ text: dated, name: shared.name }} /></>
  if (customer)
    return (
      <>
        {title}
        <p className="shared-who"><strong>{customer.name}</strong> {customer.business} <button className="secondary" onClick={() => setWho(null)}>{t('Someone else')}</button></p>
        <Reply customer={customer} invoiceId={openInvoice(customer).id} onAdd={(events) => onAdd(customer.id, events)} onDetails={(set) => onDetails(customer.id, set)} ai={backend.ai} start={text.trim()} onDone={() => onOpen(customer.id)} />
      </>
    )
  return (
    <>
      {title}
      <section className="shared-in">
        <textarea rows="3" value={text} maxLength={LONGEST} onChange={(e) => setText(e.target.value)} placeholder={t('Press and hold here, then Paste')} aria-label={t('What they said')} />
        {shared.name && !shared.text && <p role="alert">{t('No chat was found in that file.')}</p>}
        {text.trim() && (
          <>
            <h3>{t('Who sent this?')}</h3>
            {owing.length > 6 && <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={t('Find a name')} aria-label={t('Find a name')} />}
            <div className="shared-list">
              {shown.map((c) => (
                <button className="task" key={c.id} onClick={() => setWho(c.id)}>
                  <span className="who"><strong>{c.name}</strong><small>{c.business}</small></span>
                  <span className="money"><strong>{rupees(owed(c))}</strong></span>
                </button>
              ))}
            </div>
            {!shown.length && <p className="muted">{t('Nobody who owes you money matches.')}</p>}
            <small>{t(backend.ai ? 'Choose a name and the text goes to Groq to be read, without phone numbers. Nothing is saved until you confirm.' : 'Nothing is saved until you confirm.')}</small>
          </>
        )}
      </section>
    </>
  )
}
