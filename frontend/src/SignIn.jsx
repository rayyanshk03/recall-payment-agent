// The door to the owner's own shop.
import { useState } from 'react'
import { account, nameShop, signInError, withEmail, withGoogle } from './auth.js'
import { switchLedger } from './store.js'
import { t } from './i18n.js'
import { Tongue } from './Say.jsx'

// Off until an email service is connected: Supabase's own sender does not reach real shopkeepers.
const EMAIL = import.meta.env.VITE_EMAIL_SIGN_IN === 'on'

export default function SignIn() {
  return (
    <section className="door">
      <Tongue />
      {account ? <NameShop /> : <Enter />}
      <button className="door-demo" onClick={() => switchLedger('demo')}>{t('Look around the demo shop instead')}</button>
      <a className="door-demo" href="/privacy.html">{t('What Recall keeps, and where')}</a>
    </section>
  )
}

// This device has no copy and the database did not answer. An empty shop here would be a lie.
export function Unreachable() {
  return (
    <section className="door">
      <h2>{t('Your shop could not be opened')}</h2>
      <p role="alert">{t('Your customers are safe online, but this device could not reach them. Check your internet and try again.')}</p>
      <button className="go" onClick={() => window.location.reload()}>{t('Try again')}</button>
      <button className="door-demo" onClick={() => switchLedger('demo')}>{t('Look around the demo shop instead')}</button>
    </section>
  )
}

function Enter() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(signInError)
  const [sent, setSent] = useState(false)

  const run = async (action) => {
    setBusy(true)
    setNote('')
    try {
      await action()
    } catch (error) {
      setNote(error.status === 429 ? t('Too many tries. Wait a minute, then try again.') : t('That did not work. Try again.'))
      setBusy(false)
    }
  }
  const mail = (e) => {
    e.preventDefault()
    run(async () => {
      await withEmail(email.trim())
      setSent(true)
      setBusy(false)
    })
  }

  if (sent)
    return (
      <>
        <h2>{t('Check your email')}</h2>
        <p role="status">{t('We sent a sign-in link to {email}. Open it in this browser.', { email: email.trim() })}</p>
        <button className="secondary" onClick={() => setSent(false)}>{t('Use another email')}</button>
      </>
    )
  return (
    <>
      <h2>{t('Your shop, only yours')}</h2>
      <p>{t('Sign in so nobody else can see your customers or what Recall remembers about them.')}</p>
      <button className="go" onClick={() => run(withGoogle)} disabled={busy}>{t('Continue with Google')}</button>
      {EMAIL && <form onSubmit={mail}>
        <label htmlFor="door-email">{t('Or get a sign-in link by email')}</label>
        <div>
          <input id="door-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('you@example.com')} />
          <button className="primary" disabled={busy}>{t('Send link')}</button>
        </div>
      </form>}
      {note && <p role="alert">{note}</p>}
    </>
  )
}

function NameShop() {
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const save = async (e) => {
    e.preventDefault()
    try {
      await nameShop(name.trim())
      window.location.reload()
    } catch {
      setNote(t('The name was not saved. Try again.'))
    }
  }
  return (
    <>
      <h2>{t('What is your shop called?')}</h2>
      <p>{t('Recall signs your messages with this name.')}</p>
      <form onSubmit={save}>
        <label htmlFor="door-shop">{t('Shop name')}</label>
        <div>
          <input id="door-shop" required maxLength="120" pattern=".*\S.*" autoComplete="organization" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="primary">{t('Open my shop')}</button>
        </div>
      </form>
      {note && <p role="alert">{note}</p>}
    </>
  )
}
