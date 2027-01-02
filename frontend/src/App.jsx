import { useEffect, useState } from 'react'
import { ledger, locked, newBill, newCustomer, unreachable, shopId, useCustomers, useEdits, today, writerId } from './store.js'
import { forMemory, lessons } from './lessons.js'
import { post, useBackend } from './api.js'
import Sidebar from './Sidebar.jsx'
import Today from './Today.jsx'
import Round from './Round.jsx'
import Learn from './Learn.jsx'
import Customers from './Customers.jsx'
import Customer from './Customer.jsx'
import AddCustomer from './AddCustomer.jsx'
import Analytics from './Analytics.jsx'
import MemoryTest from './MemoryTest.jsx'
import Game from './Game.jsx'
import VoiceAgent from './VoiceAgent.jsx'
import Shared from './Shared.jsx'
import { takeShared } from './share.js'
import SignIn, { Unreachable } from './SignIn.jsx'
import { account } from './auth.js'
import { spread, withDate } from './ledger.js'
import { hindi, t } from './i18n.js'

export default function App() {
  const { customers, addEvents, addBill, removeBill, saveCustomer, editCustomer, redate, removeCustomer, reset, older, claimOlder, saving } = useCustomers()
  const { edits, addEdit, forget } = useEdits()
  // A page name or a customer id. #desk/learn opens a page directly.
  const [view, setView] = useState(() => window.location.hash.split('/')[1] || (customers.length ? 'today' : 'add'))
  const [round, setRound] = useState(null) // kept here so leaving the page does not lose the approvals
  const [memory, setMemory] = useState(true)
  const backend = useBackend()
  const [synced, setSynced] = useState(0) // bumps when Hindsight has new memories
  const [notice, setNotice] = useState('')
  const [shared, setShared] = useState(null) // { text, name } from WhatsApp
  const receive = (got) => {
    setShared(got)
    setView('shared')
  }
  useEffect(() => {
    if (ledger === 'mine' && !locked && !unreachable) takeShared().then((got) => got && receive(got))
  }, [])

  // Takes one event, or several that came together, such as a payment and a promise for the rest.
  const record = (id, said) => {
    const before = customers.find((c) => c.id === id)
    const events = spread(before, [said].flat())
    addEvents(id, events)
    if (!backend.memory) return
    Promise.all(events.map((event, i) => post('events', { customer: { ...before, events: [...before.events, ...events.slice(0, i)] }, event }))).then(
      () => setSynced((n) => n + 1),
      () => setNotice(t('Not saved to memory. Press Sync memory.')),
    )
    // A payment or a missed date settles whether the last message worked.
    const after = customers.map((c) => (c.id === id ? { ...c, events: [...c.events, ...events] } : c))
    saveLessons(after, customers).catch(() => setNotice(t('Not saved to memory. Press Sync memory.')))
  }
  // Sends the counts that changed, or all of them when there is nothing to compare with.
  const saveLessons = async (now, before = []) => {
    const old = new Set(forMemory(lessons(before)).map((l) => JSON.stringify(l)))
    const changed = forMemory(lessons(now)).filter((l) => !old.has(JSON.stringify(l)))
    if (changed.length) await post('lessons', { shop: shopId, lessons: changed }, 600000)
    return changed.length
  }

  // The owner changed a draft before sending it: that is how Recall learns to write like them.
  const learnStyle = (draft, sent) => {
    const tidy = (text) => text.replace(/\s+/g, ' ').trim().slice(0, 600)
    if (!tidy(sent) || tidy(draft) === tidy(sent)) return
    const edit = { date: today, draft: tidy(draft), sent: tidy(sent) }
    addEdit(edit)
    if (backend.memory) post('style', { writer: writerId(), ...edit }).catch(() => setNotice(t('Your edit was not saved to memory.')))
  }

  const addCustomer = (details) => {
    const customer = newCustomer(details)
    saveCustomer(customer)
    return customer.id
  }
  // A sale on credit: one more bill for this customer, or a new customer with their first. Returns how to take it back.
  const addSale = ({ customer, name, phone, ...sale }) => {
    setRound(null)
    if (!customer) {
      const id = addCustomer({ name, business: name, phone, ...sale })
      return { id, undo: () => removeCustomer(id) }
    }
    const bill = newBill(sale)
    addBill(customer.id, bill)
    if (phone && !customer.phone) editCustomer(customer.id, { phone })
    return { id: customer.id, undo: () => { removeBill(customer.id, bill.id); setRound(null) } }
  }
  // Waits for Hindsight, so the first suggestion already knows the chat.
  const importChat = async (customer) => {
    saveCustomer(customer)
    if (backend.memory && customer.events.length) {
      try {
        const { saved } = await post('sync', { customers: [customer] }, 180000)
        setNotice(t('{n} memories saved', { n: saved }))
        await saveLessons([...customers.filter((c) => c.id !== customer.id), customer], customers)
      } catch {
        setNotice(t('Not saved to memory. Press Sync memory.'))
      }
    }
    setView(customer.id)
  }
  // One customer at a time: saving takes a while, and this shows how far it has got.
  const sync = async () => {
    let saved = 0
    try {
      for (const [n, c] of customers.entries()) {
        setNotice(t('Syncing {n} of {all}…', { n: n + 1, all: customers.length }))
        saved += (await post('sync', { customers: [c] }, 600000)).saved
      }
      setNotice(t('Saving what works in your shop…'))
      const learned = await saveLessons(customers)
      setNotice(t('{n} memories in Hindsight', { n: saved + learned }))
    } catch {
      setNotice(t('Sync stopped after {n} memories. Check the backend.', { n: saved }))
    }
    setSynced((n) => n + 1)
  }

  const edit = (id, set, bill) => {
    editCustomer(id, set, bill)
    setRound(null) // its drafts were written for the old details
  }
  // The day was typed wrong. Memory keeps one record per promise, so saving it again corrects it there too.
  const correctDay = (id, event, promise_date) => {
    redate(id, event, promise_date)
    setRound(null)
    if (!backend.memory) return
    post('events', { customer: withDate(customers.find((c) => c.id === id), { event, promise_date }), event: { ...event, promise_date } }).then(
      () => setSynced((n) => n + 1),
      () => setNotice(t('Not saved to memory. Press Sync memory.')),
    )
  }
  // Returns what went wrong, or nothing. Memory goes first: once the customer is gone, nobody could find it again.
  const remove = async (gone) => {
    if (!window.confirm(t(account ? 'Delete {shop}, with its bills, history and memory, on every device? This cannot be undone.' : 'Delete {shop}, with its bills and history? This cannot be undone.', { shop: gone.business }))) return ''
    if (account && ledger === 'mine') {
      try {
        await post('forget', { id: gone.id })
      } catch {
        if (gone.events.length) return t('Not deleted. Recall could not reach its memory to clear it. Check your internet and try again.')
      }
    }
    removeCustomer(gone.id)
    setRound((r) => r && { ...r, items: r.items.filter((i) => i.customer.id !== gone.id), total: r.total - r.items.filter((i) => i.customer.id === gone.id).length })
    setNotice(t('{shop} deleted', { shop: gone.business }))
    setView('list')
    return ''
  }

  const startOver = () => {
    if (!window.confirm(t(ledger === 'demo' ? 'Reset the demo ledger?' : account ? 'Remove every customer from your shop, on every device? This cannot be undone.' : 'Remove every customer from your shop? This cannot be undone.'))) return
    reset()
    forget()
    setRound(null)
    setView(ledger === 'demo' ? 'today' : 'add')
  }

  const customer = customers.find((c) => c.id === view)

  if (locked) return <SignIn />
  if (unreachable) return <Unreachable />

  return (
    <div className="app">
      <Sidebar view={view} setView={setView} customers={customers} backend={backend} notice={notice} saving={saving} onSync={sync} onReset={startOver} />

      <main className="content" key={view}>
        <div className="sweep" aria-hidden="true"><i /><i /><i /></div>
        {older.length > 0 && (
          <p className="older" role="status">
            {t(older.length === 1 ? 'This browser has {n} customer from before you had an account.' : 'This browser has {n} customers from before you had an account.', { n: older.length })}
            <button className="secondary" onClick={claimOlder}>{t('They are mine, move them here')}</button>
          </p>
        )}
        {hindi && ['learn', 'fool', 'memorytest'].includes(view) && <p className="older">{t('This page is in English for now.')}</p>}
        <VoiceAgent customers={customers} onRecord={record} onNavigate={setView} />
        {view === 'list' ? (
          <Customers customers={customers} onOpen={setView} />
        ) : view === 'shared' && shared ? (
          <Shared shared={shared} customers={customers} backend={backend} onImport={importChat} onAdd={record} onDetails={edit} onOpen={setView} onCancel={() => setView('today')} />
        ) : view === 'add' ? (
          <AddCustomer customers={customers} backend={backend} onImport={importChat} onAdd={addCustomer} onOpen={setView} onCancel={() => setView('today')} />
        ) : view === 'round' ? (
          <Round customers={customers} backend={backend} round={round} setRound={setRound} onRecord={record} onEdit={learnStyle} onOpen={setView} />
        ) : view === 'learn' ? (
          <Learn customers={customers} backend={backend} edits={edits} onRound={() => setView('round')} onCompare={() => setView('memorytest')} />
        ) : view === 'analytics' ? (
          <Analytics customers={customers} onOpen={setView} />
        ) : view === 'fool' ? (
          <Game backend={backend} onReal={() => setView('today')} />
        ) : view === 'memorytest' ? (
          <MemoryTest customers={customers} backend={backend} />
        ) : customer ? (
          <Customer key={customer.id} customer={customer} customers={customers} memory={memory} setMemory={setMemory} onAdd={(e) => record(customer.id, e)} onEdit={learnStyle} onChange={edit} onRedate={(event, day) => correctDay(customer.id, event, day)} onRemove={remove} backend={backend} synced={synced} />
        ) : (
          <Today customers={customers} onSale={addSale} onOpen={setView} onRound={() => setView('round')} onPaste={(text) => receive({ text, name: '' })} />
        )}
        <footer>{backend.ai ? t('AI suggestions can be wrong. Read before you send.') : t('Offline preview: suggestions come from fixed rules, not AI.')}</footer>
      </main>
    </div>
  )
}
