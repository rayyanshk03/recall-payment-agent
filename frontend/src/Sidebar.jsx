// One dark shape, big words. The lime highlight is the only loud thing, and it breaks out of the edge.
import { motion } from 'motion/react'
import { ChevronUp, Download, LogOut, Plus, RefreshCw, RotateCcw } from 'lucide-react'
import { closeShop, exportCsv, ledger, shop, switchLedger } from './store.js'
import { account, signOut } from './auth.js'
import { turnOff } from './push.js'
import { clearShared } from './share.js'
import { Eyes } from './Shapes.jsx'
import { Tongue } from './Say.jsx'
import { t } from './i18n.js'

const NAV = [
  ['today', 'Today'],
  ['round', 'Daily round'],
  ['learn', 'Watch it learn'],
  ['list', 'Customers'],
  ['analytics', 'Analytics'],
  ['fool', 'Fool Recall'],
]

export default function Sidebar({ view, setView, customers, backend, notice, saving, onSync, onReset }) {
  // The memory test opens from Watch it learn; a customer page belongs to Customers.
  const active = view === 'memorytest' ? 'learn' : NAV.some(([id]) => id === view) ? view : view === 'add' ? null : 'list'
  const { left, failed } = saving
  const online = left ? (failed ? t(left === 1 ? '{n} change waiting to be saved online' : '{n} changes waiting to be saved online', { n: left }) : t('Saving…')) : failed ? t('Not connected. Showing your last copy') : ''
  const leave = async () => {
    if (!(await closeShop())) return
    await clearShared()
    await turnOff().catch(() => {}) // the next person on this phone must not get this shop's mornings
    signOut().finally(() => switchLedger('demo'))
  }
  return (
    <aside>
      <div className="top-line">
        <a className="brand" href="#" title={t('Back to the home page')}><h1>{t('Recall')}</h1><Eyes /></a>
        <Tongue />
      </div>

      <nav aria-label={t('Main')}>
        {NAV.map(([id, label]) => (
          <button key={id} className={active === id ? 'on' : ''} aria-current={active === id ? 'page' : undefined} onClick={() => setView(id)}>
            {active === id && <motion.i layoutId="nav" transition={{ type: 'spring', stiffness: 380, damping: 34 }} />}
            <span>{t(label)}</span>
          </button>
        ))}
        <button className="add" onClick={() => setView('add')}><Plus size={18} />{' '}{t('Add customer')}</button>
      </nav>

      <details className="side-ledger">
        <summary>
          <span>
            <strong>{shop.name}</strong>
            <small role="status"><i className={backend.memory && !online ? 'live' : ''} /> {online || notice || t(backend.memory ? 'Hindsight connected' : 'Hindsight offline')}</small>
          </span>
          <ChevronUp size={18} />
        </summary>
        <div className="side-tools">
          <button onClick={() => switchLedger(ledger === 'demo' ? 'mine' : 'demo')}>{ledger === 'demo' ? t('Open my own shop') : t('Switch to the demo ledger')}</button>
          {backend.memory && <button onClick={onSync}><RefreshCw size={15} />{' '}{t('Sync memory')}</button>}
          <button onClick={() => exportCsv(customers)}><Download size={15} />{' '}{t('Export')}</button>
          <button onClick={onReset}><RotateCcw size={15} /> {ledger === 'demo' ? t('Reset') : t('Clear')}</button>
          {account && <button onClick={leave}><LogOut size={15} />{' '}{t('Sign out')}</button>}
          {account && <small>{account.email}<br />{online || t('Saved online')}</small>}
        </div>
      </details>
    </aside>
  )
}
