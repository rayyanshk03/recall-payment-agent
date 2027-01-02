// The owner's own choice: told once in the morning when there is somebody to contact, on this phone or by email.
import { useEffect, useState } from 'react'
import { Bell, Mail } from 'lucide-react'
import { account, reminder } from './auth.js'
import { isOn, turnOff, turnOn } from './push.js'
import { t } from './i18n.js'

export default function Reminder() {
  const [phone, setPhone] = useState(null) // null: not known or not possible, so nothing is offered
  const [email, setEmail] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!account) return
    reminder.get().then(setEmail, () => {})
    isOn().then(setPhone, () => {})
  }, [])
  if (phone === null && email === null) return null

  const change = async (run) => {
    setBusy(true)
    setNote('')
    try {
      await run()
    } catch {
      setNote(t('That was not saved. Check your internet and try again.'))
    }
    setBusy(false)
  }
  const changePhone = () => change(async () => {
    if (phone) {
      await turnOff()
      return setPhone(false)
    }
    setNote(t('Turning on…'))
    if ((await turnOn()) === 'blocked') return setNote(t('Your phone is blocking notifications. Allow them for Recall in the phone’s settings, then try again.'))
    setPhone(true)
    setNote('')
  })
  const changeEmail = () => change(async () => {
    await reminder.set(!email)
    setEmail(!email)
  })
  return (
    <section className="morning">
      <p>
        <strong>{phone || email ? t('Morning reminder is on') : t('Get this each morning')}</strong>
        <small>{t('Around 8 AM, on days with someone to contact. It says how many people, never their names.')}</small>
      </p>
      <div className="actions">
        {phone !== null && <button className={phone ? 'primary' : 'secondary'} aria-pressed={phone} onClick={changePhone} disabled={busy}><Bell size={17} />{' '}{phone ? t('On this phone: on') : t('On this phone')}</button>}
        {email !== null && <button className={email ? 'primary' : 'secondary'} aria-pressed={email} onClick={changeEmail} disabled={busy}><Mail size={17} />{' '}{email ? t('By email: on') : t('By email')}</button>}
      </div>
      {note && <p role={busy ? 'status' : 'alert'}>{note}</p>}
    </section>
  )
}
