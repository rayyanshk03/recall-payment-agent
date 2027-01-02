import './install.js' // first, so Chrome's offer to install is not missed
import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/bricolage-grotesque/opsz.css'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/anek-devanagari' // downloaded only when the page is in Hindi, see hindi.css
import App from './App.jsx'
import Landing from './Landing.jsx'
import { MotionConfig } from 'motion/react'
import { Shutters } from './Shapes.jsx'
import './styles.css'
import './shapes.css'
import './desk.css'
import './sidebar.css'
import './agent.css'
import './hindi.css'
import { lang, stale } from './i18n.js'

document.documentElement.lang = lang

function Root() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const update = () => {
      if (stale()) return window.location.reload()
      setHash(window.location.hash); window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  const desk = hash.startsWith('#desk')
  return (
    <MotionConfig reducedMotion="user">
      <Shutters key={String(desk)} />
      {desk ? <App /> : <Landing />}
    </MotionConfig>
  )
}

createRoot(document.getElementById('root')).render(<Root />)
