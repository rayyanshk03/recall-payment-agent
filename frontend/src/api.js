import { useEffect, useState } from 'react'
import { token } from './auth.js'

// In development the Vite proxy sends /api to the local backend.
// In production set VITE_API_URL to the backend's URL (no trailing slash) in Vercel's env.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const url = (path) => `${BASE}/api/${path}`

// `open` leaves the account out: the game must not fill a shop's memory with a made-up player.
export async function post(path, body, timeout = 60000, { open = false } = {}) {
  const key = open ? null : await token()
  const response = await fetch(url(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key && { Authorization: `Bearer ${key}` }) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  })
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  return response.json()
}

// Which parts of the backend are running. Both false when it is not there at all.
export function useBackend() {
  const [backend, setBackend] = useState({ memory: false, ai: false })
  useEffect(() => {
    fetch(url('health'))
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((b) => setBackend({ memory: !!b.memory, ai: !!b.ai }))
      .catch(() => {})
  }, [])
  return backend
}
