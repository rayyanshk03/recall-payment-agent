// Recall on the home screen. Shown in the owner's own shop, until it is installed or they say no.
import { useState, useSyncExternalStore } from 'react'
import { install, installed, iphone, offered, watch } from './install.js'
import { ledger } from './store.js'
import { t } from './i18n.js'

const KEY = 'recall-no-install'
const refused = () => {
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    return false
  }
}

export default function Install() {
  const offer = useSyncExternalStore(watch, offered)
  const [hidden, setHidden] = useState(refused)
  const apple = iphone()
  if (hidden || ledger !== 'mine' || installed() || !(offer || apple)) return null

  const no = () => {
    setHidden(true)
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* it asks again next time */
    }
  }
  return (
    <section className="morning">
      <p>
        <strong>{t('Put Recall on your phone')}</strong>
        <small>{apple ? t('Press the Share button in Safari, then Add to Home Screen. You sign in once more there.') : t('It opens like an app, and you can share a WhatsApp chat straight to it.')}</small>
      </p>
      <div className="actions">
        {!apple && <button className="primary" onClick={install}>{t('Add it')}</button>}
        <button className="secondary" onClick={no}>{t(apple ? 'Got it' : 'Not now')}</button>
      </div>
    </section>
  )
}
