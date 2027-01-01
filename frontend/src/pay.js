// Payment links. The money goes from the customer's UPI app straight to the shop. Recall never holds it.
// Everything sits after the #, so the details of a payment are never sent to our server.

// name@bank. An email address has a dot after the @, a UPI ID does not.
export const isUpi = (id) => /^[a-z0-9][a-z0-9._-]{1,98}@[a-z][a-z0-9]{1,63}$/i.test(id)

const MOST = 10000000
const round = (n) => Math.round(Number(n) * 100) / 100
export const isAmount = (n) => round(n) > 0 && round(n) <= MOST
const tidy = (text, most) => String(text ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, most)

export function payLink({ origin, upi, demo, shop, amount, bill }) {
  if (!isAmount(amount) || !(demo || isUpi(upi))) return ''
  const details = new URLSearchParams({ ...(demo ? { demo: 1 } : { to: upi }), shop: tidy(shop, 60), rs: round(amount), ...(bill && { bill: tidy(bill, 30) }) })
  return `${origin}/pay.html#${details}`
}

// Reads a link back. Null when it is cut short or changed into something that cannot be paid.
export function readLink(hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const upi = (q.get('to') ?? '').trim()
  const demo = q.has('demo')
  const amount = /^\d+(\.\d{1,2})?$/.test(q.get('rs') ?? '') ? Number(q.get('rs')) : 0
  const shop = tidy(q.get('shop'), 60)
  if (!isAmount(amount) || !shop || !(demo || isUpi(upi))) return null
  return { demo, upi: demo ? '' : upi, shop, amount, bill: tidy(q.get('bill'), 30) }
}

// What a UPI app opens. Some apps misread an encoded @ or a + for a space, and want two decimals.
export function upiUri({ upi, shop, amount, bill }) {
  const note = `Bill ${bill}`.replace(/[^a-z0-9]+/gi, ' ').trim()
  return `upi://pay?pa=${upi}&pn=${encodeURIComponent(shop)}&am=${amount.toFixed(2)}&cu=INR${bill ? `&tn=${encodeURIComponent(note)}` : ''}`
}

// What goes into the history. The server refuses a longer entry, so the message gives way and the amount stays.
export const entry = (text, extra = '') => text.slice(0, 500 - extra.length) + extra

// How much to ask for: what the suggestion asks for, else the first amount its message names, else the whole bill.
export function askFor(advice, left) {
  if (advice?.amount > 0 && advice.amount <= left) return advice.amount
  const named = Number(/(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(advice?.message ?? '')?.[1].replace(/,/g, ''))
  return named > 0 && named <= left ? named : left
}
