// Signing in, for the owner's own shop. The demo and the game never need it.
// Without the two settings below the site works as before, with no accounts.
import { t } from './i18n.js'
const URL_ = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_KEY // the publishable key: made to be public
export const canSignIn = !!(URL_ && KEY)

const wantsShop = () => {
  try {
    return localStorage.getItem('recall-ledger') === 'mine'
  } catch {
    return false
  }
}

const params = new URLSearchParams(window.location.search)
// The morning email opens the owner's shop, whichever one this browser showed last.
if (params.has('mine')) {
  try {
    localStorage.setItem('recall-ledger', 'mine')
  } catch {
    /* storage unavailable: the demo opens */
  }
  window.history.replaceState(null, '', window.location.pathname + window.location.hash)
}
const returning = params.has('code') || params.has('error')

// Visitors to the demo never download the sign-in code.
let client = null
const supabase = async () => {
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js')
    client = createClient(URL_, KEY, { auth: { flowType: 'pkce' } })
  }
  return client
}

export let account = null // { id, email, shopName, upi }
export let signInError = ''

// Runs once, before the ledger is opened, so the right shop is read from the start.
if (canSignIn && wantsShop()) {
  try {
    const { data, error } = await (await supabase()).auth.getSession()
    const user = data.session?.user
    if (user) account = { id: user.id, email: user.email, shopName: (user.user_metadata.shop_name ?? '').trim(), upi: user.user_metadata.upi_id ?? '' }
    else if (returning) signInError = params.get('error') === 'access_denied' ? t('Sign-in was cancelled.') : t('That link did not work. It may be old, or opened in another browser.')
    else if (error) signInError = t('Your sign-in could not be checked. Try again.')
  } catch {
    signInError = t('Sign-in could not be reached. Check your connection.')
  }
  if (returning) window.history.replaceState(null, '', window.location.pathname + '#desk')
}

const back = () => window.location.origin + window.location.pathname

export async function withGoogle() {
  const { error } = await (await supabase()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back() } })
  if (error) throw error
}

export async function withEmail(email) {
  const { error } = await (await supabase()).auth.signInWithOtp({ email, options: { emailRedirectTo: back() } })
  if (error) throw error
}

export async function nameShop(shopName) {
  const { error } = await (await supabase()).auth.updateUser({ data: { shop_name: shopName } })
  if (error) throw error
}

// Where customers pay. Read from the server, because this browser's copy can be an hour old.
export const upiId = {
  get: async () => {
    const { data, error } = await (await supabase()).auth.getUser()
    if (error) throw error
    return data.user.user_metadata.upi_id ?? ''
  },
  set: async (upi) => {
    const { error } = await (await supabase()).auth.updateUser({ data: { upi_id: upi } })
    if (error) throw error
  },
}

export async function signOut() {
  await (await supabase()).auth.signOut({ scope: 'local' })
}

// The shop's customers, kept in Supabase. The database only ever shows an account its own rows.
const PAGE = 500
const answer = async (query) => {
  // No retries here: the ledger keeps the change and tries again itself.
  const { data, error } = await query.retry(false).abortSignal(AbortSignal.timeout(12000))
  if (error) throw error
  return data
}
const table = async () => {
  await token() // stops here when the sign-in has ended, before the database answers with an empty shop
  return (await supabase()).from('customers')
}
export const remote = {
  all: async () => {
    const list = []
    for (let from = 0; ; from += PAGE) {
      const rows = await answer((await table()).select('doc').order('created_at').order('id').range(from, from + PAGE - 1))
      list.push(...rows.map((r) => r.doc))
      if (rows.length < PAGE) return list
    }
  },
  get: async (id) => (await answer((await table()).select('doc, version').eq('id', id)))[0] ?? null,
  add: async (customer) => {
    try {
      await answer((await table()).insert({ id: customer.id, doc: customer }))
    } catch (error) {
      if (error.code !== '23505') throw error // already there: an earlier try got through
    }
  },
  // Writes only if nobody changed the row since it was read.
  swap: async (id, version, doc) => (await answer((await table()).update({ doc, version: version + 1 }).eq('id', id).eq('version', version).select('id'))).length === 1,
  remove: async (ids) => {
    for (let i = 0; i < ids.length; i += 50) await answer((await table()).delete().in('id', ids.slice(i, i + 50)))
  },
}

// The morning email. A row in the table means the owner asked for it.
export const reminder = {
  get: async () => {
    await token()
    return (await answer((await supabase()).from('reminders').select('owner'))).length > 0
  },
  set: async (on) => {
    await token()
    const rows = (await supabase()).from('reminders')
    try {
      await answer(on ? rows.insert({ owner: account.id }) : rows.delete().eq('owner', account.id))
    } catch (error) {
      if (error.code !== '23505') throw error // already on, from another phone
    }
  },
}

// Phones that get the morning notification.
export const phones = {
  list: async () => {
    await token()
    return answer((await supabase()).from('phones').select('endpoint'))
  },
  add: async (phone) => {
    await token()
    try {
      await answer((await supabase()).from('phones').insert(phone))
    } catch (error) {
      if (error.code !== '23505') throw error // this phone is already there
    }
  },
  remove: async (endpoint) => {
    await token()
    await answer((await supabase()).from('phones').delete().eq('endpoint', endpoint))
  },
}

// A fresh token for the server. Null on the demo.
export async function token() {
  if (!account) return null
  const { data } = await (await supabase()).auth.getSession()
  if (!data.session) throw new Error('Sign in again')
  return data.session.access_token
}
