// Signing in, for the owner's own shop. The demo and the game never need it.
// Without the two settings below the site works as before, with no accounts.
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

export let account = null // { id, email, shopName }
export let signInError = ''

// Runs once, before the ledger is opened, so the right shop is read from the start.
if (canSignIn && wantsShop()) {
  try {
    const { data, error } = await (await supabase()).auth.getSession()
    const user = data.session?.user
    if (user) account = { id: user.id, email: user.email, shopName: (user.user_metadata.shop_name ?? '').trim() }
    else if (returning) signInError = params.get('error') === 'access_denied' ? 'Sign-in was cancelled.' : 'That link did not work. It may be old, or opened in another browser.'
    else if (error) signInError = 'Your sign-in could not be checked. Try again.'
  } catch {
    signInError = 'Sign-in could not be reached. Check your connection.'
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

export async function signOut() {
  await (await supabase()).auth.signOut({ scope: 'local' })
}

// A fresh token for the server. Null on the demo.
export async function token() {
  if (!account) return null
  const { data } = await (await supabase()).auth.getSession()
  if (!data.session) throw new Error('Sign in again')
  return data.session.access_token
}
