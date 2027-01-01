// The owner's own choice: one email in the morning when there is somebody to contact.
import { useEffect, useState } from 'react'
import { account, reminder } from './auth.js'
import { t } from './i18n.js'

export default function Reminder() {
  const [on, setOn] = useState(null) // null: not known, so nothing is offered
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    if (account) reminder.get().then(setOn, () => {})
  }, [])
  if (on === null) return null

  const change = async () => {
    setBusy(true)
    setNote('')
    try {
      await reminder.set(!on)
      setOn(!on)
    } catch {
      setNote(t('That was not saved. Check your internet and try again.'))
    }
    setBusy(false)
  }
  return (
    <section className="morning">
      <p>
        <strong>{on ? t('Morning email is on') : t('Get this by email each morning')}</strong>
        <small>{on ? t('Around 8 AM to {email}, on days with someone to contact.', { email: account.email }) : t('Only how many people to contact. No customer names.')}</small>
      </p>
      <button className="secondary" onClick={change} disabled={busy}>{on ? t('Turn off') : t('Turn on')}</button>
      {note && <p role="alert">{note}</p>}
    </section>
  )
}
