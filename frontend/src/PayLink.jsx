// The payment link that goes under a message, and the UPI ID it pays to.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { asking, callScript, openBills, openDispute, rupees } from './advice.js'
import { account, upiId } from './auth.js'
import { askFor, isAmount, isUpi, payLink } from './pay.js'
import { ledger, owed, shop, today } from './store.js'
import { t } from './i18n.js'
import { Say } from './Say.jsx'

const demo = ledger === 'demo'
let upi = account?.upi ?? ''
const watchers = new Set()
const set = (next) => {
  upi = next
  watchers.forEach((tell) => tell())
}
const useUpi = () => useSyncExternalStore((tell) => { watchers.add(tell); return () => watchers.delete(tell) }, () => upi)

// Another phone may have changed it since this one signed in, and money would go to the old ID.
let changed = false
const refresh = () => upiId.get().then((fresh) => changed || set(fresh), () => {})
if (account) {
  refresh()
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh())
}

const linkFor = (amount, bill) => payLink({ origin: window.location.origin, upi, demo, shop: shop.name, amount, bill })

export function UpiSetup({ quiet }) {
  const now = useUpi()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  if (!account) return null

  const edit = () => {
    setText(now)
    setNote('')
    setOpen(true)
  }
  const save = async (next) => {
    if (next && !isUpi(next)) return setNote(t(/@.*\./.test(next) ? 'That looks like an email address. A UPI ID looks like name@okaxis.' : 'A UPI ID looks like name@okaxis. Find it in your UPI app, under your profile.'))
    setBusy(true)
    setNote('')
    try {
      await upiId.set(next)
      changed = true
      set(next)
      setOpen(false)
    } catch {
      setNote(t('That was not saved. Check your internet and try again.'))
    }
    setBusy(false)
  }

  if (!open && quiet && now) return null
  if (!open && quiet) return <button type="button" className="secondary pay-add" onClick={edit}>{t('Add a UPI payment link')}</button>
  return (
    <section className={quiet ? 'morning pay-setup quiet' : 'morning pay-setup'}>
      {open ? (
        <form onSubmit={(e) => { e.preventDefault(); save(text.trim()) }}>
          <label>
            <strong>{t('Your UPI ID')}</strong>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('name@okaxis')} maxLength="160" autoComplete="off" autoCapitalize="none" spellCheck="false" inputMode="email" required autoFocus />
          </label>
          <div className="pay-buttons">
            <button className="primary" disabled={busy}>{t('Save')}</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setOpen(false)}>{t('Cancel')}</button>
            {now && <button type="button" className="secondary" disabled={busy} onClick={() => save('')}>{t('Remove')}</button>}
          </div>
          <small>{t('Customers pay you directly. Recall never touches the money, and never needs your PIN.')}</small>
        </form>
      ) : (
        <>
          <p>
            <strong>{now ? t('UPI payment links are on') : t('Get paid by UPI')}</strong>
            <small>{now ? <Say text="Money goes to {upi}. {test} from another person’s phone." upi={now} test={<a href={linkFor(1, '')} target="_blank" rel="noreferrer">{t('Test it with ₹1')}</a>} /> : t('Add your UPI ID once, and your messages can carry a payment link.')}</small>
          </p>
          <button className="secondary" onClick={edit}>{now ? t('Change') : t('Add UPI ID')}</button>
        </>
      )}
      {note && <p role="alert">{note}</p>}
    </section>
  )
}

// Kept apart from the message, so the AI learns the owner's words and never sees the link.
// `full` is for a statement, which asks for everything that is owed.
export function usePayLink(customer, advice, full = false) {
  const ready = !!useUpi() || demo
  const ask = asking(customer, today)
  const bill = ask?.bills[0]
  const left = owed(customer) // the owner may ask for more than is due, never more than is owed
  const start = !bill ? 0 : full ? left : askFor(advice, ask.amount)
  // Nobody asks for money in the middle of a dispute, and a link cannot be read out on a call.
  const fits = !!bill && !openDispute(customer, bill) && !callScript(advice?.message)
  const [on, setOn] = useState(fits)
  const [amount, setAmount] = useState(String(start))
  useEffect(() => {
    setOn(fits)
    setAmount(String(start))
  }, [fits, start])

  const good = isAmount(amount) && Number(amount) <= left
  const link = bill && ready && good ? linkFor(Number(amount), (full ? openBills(customer) : ask.bills).length > 1 ? '' : bill.id) : ''
  const used = on && !!link
  const row = !bill ? null : !ready ? <UpiSetup quiet /> : (
    <div className="pay-row">
      <label><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />{' '}{t('Add UPI payment link')}</label>
      {on && <label>₹ <input type="number" inputMode="decimal" min="1" max={left} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={t('Amount in the payment link')} /></label>}
      {used && <a href={link} target="_blank" rel="noreferrer">{t('See page and QR code')}</a>}
      {on && !good && <small role="alert">{t('Enter an amount up to {amount}. The link is left out until then.', { amount: rupees(left) })}</small>}
    </div>
  )
  return {
    row,
    add: (text) => (used ? `${text}\n\n${t('Pay {amount} by UPI', { amount: rupees(Number(amount)) })}: ${link}` : text),
    note: used ? ` (with a UPI payment link for ${rupees(Number(amount))})` : '',
  }
}
