// Server only. The secret key can read every shop, so it must never reach the browser.
import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

export const database = () =>
  createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

export const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export const answer = async (query) => {
  const { data, error } = await query
  if (error) throw error
  return data
}

const PAGE = 500

// Every row, a page at a time. The query must be sorted.
export async function everything(query) {
  const list = []
  for (let from = 0; ; from += PAGE) {
    const rows = await answer(query().range(from, from + PAGE - 1))
    list.push(...rows)
    if (rows.length < PAGE) return list
  }
}

// Only Vercel's daily call knows the secret.
export const allowed = (request) => {
  const secret = process.env.CRON_SECRET
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const wanted = Buffer.from(`Bearer ${secret}`)
  return !!secret && given.length === wanted.length && timingSafeEqual(given, wanted)
}
