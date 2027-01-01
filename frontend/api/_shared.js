// Server only. The secret key can read every shop, so it must never reach the browser.
import { createClient } from '@supabase/supabase-js'

export const database = () =>
  createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

export const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export const answer = async (query) => {
  const { data, error } = await query
  if (error) throw error
  return data
}
