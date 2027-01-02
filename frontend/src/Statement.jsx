// The customer's account as a paper slip: the owner looks at it, then sends it.
import { useState } from 'react'
import { usePayLink } from './PayLink.jsx'
import { whatsapp } from './people.js'
import { statement } from './statement.js'
import { shop, today } from './store.js'
import { t } from './i18n.js'

export default function Statement({ customer, onClose }) {
  const [note, setNote] = useState('')
  const pay = usePayLink(customer, null, true)
  const text = statement(customer, { shop: shop.name, today })
  const copy = () => navigator.clipboard.writeText(pay.add(text)).then(() => setNote(t('Copied')), () => setNote(t('Could not copy')))
  return (
    <section className="slip" aria-label={t('Statement')}>
      <div className="slip-paper">
        {text.split('\n\n').map((part, i) => (
          <p key={i}>{part.split('\n').map((line, n) => (/^\*.*\*$/.test(line) ? <strong key={n}>{line.slice(1, -1)}</strong> : <span key={n}>{line}</span>))}</p>
        ))}
      </div>
      <div className="slip-send">
        {pay.row}
        <div className="actions">
          <a className="primary" href={`https://wa.me/${whatsapp(customer.phone)}?text=${encodeURIComponent(pay.add(text))}`} target="_blank" rel="noreferrer">{t('Open in WhatsApp')}</a>
          <button className="secondary" onClick={copy}>{t('Copy')}</button>
          <button className="secondary" onClick={onClose}>{t('Close')}</button>
          <small role="status">{note}</small>
        </div>
      </div>
    </section>
  )
}
