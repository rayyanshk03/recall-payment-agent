// English or Hindi. The English sentence is the key, so a missing translation shows English, never a blank.
// Only what is shown gets translated. Saved history, approach names and everything the code compares stay in English.
import { HI } from './hi.js'

const KEY = 'recall-lang'
const read = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}
// The home page is in English only, so Hindi starts at the desk. Coming back from signing in leads there too.
const atDesk = () => window.location.hash.startsWith('#desk') || /[?&](code|error)=/.test(window.location.search)
const wanted = () => (typeof window !== 'undefined' && read() === 'hi' && atDesk() ? 'hi' : 'en')

// Fixed while the page is open. Changing it loads the page again, like changing shops does.
export const lang = wanted()
export const hindi = lang === 'hi'
export const LOCALE = hindi ? 'hi-IN' : 'en-IN'
export const stale = () => wanted() !== lang

export const choose = (next) => {
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* storage unavailable: the page stays in English */
  }
}

export const inHindi = (text) => (Object.hasOwn(HI, text) ? HI[text] : text)
const find = (text) => (hindi ? inHindi(text) : text)

// t('{n} open bills', { n: 4 })
export const t = (text, values = {}) => find(text).replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all)

// The same, in pieces, for a sentence with something bold or clickable inside.
export const pieces = (text, values) => find(text).split(/\{(\w+)\}/).map((part, i) => (i % 2 ? values[part] : part))
