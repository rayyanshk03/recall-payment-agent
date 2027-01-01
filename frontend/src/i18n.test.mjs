// Run: node src/i18n.test.mjs   (add --list to print what has no Hindi yet)
// Every sentence on the daily screens has a Hindi one, with the same blanks to fill.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { parseSync } from 'rolldown/experimental'
import { HI } from './hi.js'
import { englishDate, formatDate, rupees, callScript, advise, approachOf } from './advice.js'
import { inHindi, lang, pieces, t } from './i18n.js'
import { askFor } from './pay.js'

const keys = new Set()
// The strings an expression can turn into.
const ends = (n) => {
  if (n?.type === 'Literal' && typeof n.value === 'string') keys.add(n.value)
  else if (n?.type === 'ConditionalExpression') [n.consequent, n.alternate].forEach(ends)
  else if (n?.type === 'LogicalExpression') [n.left, n.right].forEach(ends)
}
const walk = (n) => {
  if (!n || typeof n !== 'object') return
  if (Array.isArray(n)) return n.forEach(walk)
  if (n.type === 'CallExpression' && ['t', 'titled'].includes(n.callee.name)) ends(n.arguments[0])
  if (n.type === 'JSXElement' && n.openingElement.name.name === 'Say') {
    const { value } = n.openingElement.attributes.find((a) => a.name?.name === 'text')
    ends(value.expression ?? value)
  }
  Object.values(n).forEach(walk)
}
const here = new URL('.', import.meta.url)
for (const file of readdirSync(here).filter((f) => /\.jsx?$/.test(f) && f !== 'hi.js'))
  walk(parseSync(file, readFileSync(new URL(file, here), 'utf8'), { lang: 'jsx', sourceType: 'module' }).program)
// Words that reach t() from a list or from the server.
for (const word of [
  'Today', 'Daily round', 'Watch it learn', 'Customers', 'Analytics', 'Fool Recall', // Sidebar
  'Everyone', 'Overdue', 'Missed a promise', 'WhatsApp chat', 'Type it in', 'Phone contacts', 'CSV file', // Customers, AddCustomer
  'Message', 'Call', 'Go in person', 'Leave alone', // Round
  'Action', 'Insights', 'History', 'Details', 'Friendly', 'Firm', 'Ask for the full amount', 'Offer two instalments', 'Ask for part today', // Customer
  'Invoice created', 'Promise', 'Missed promise', 'Payment', 'Reply', 'You sent', // Profile
  'Paid', 'Worked', 'Missed', 'No payment', 'Paid late', 'Moved', 'Upcoming', 'Waiting', // history.js
  'Pakka', 'Half pakka', 'Kaccha', 'Hawa', // pakka.js
  'Reason', 'You asked', // Import
  'What works with this customer?', 'Can I trust their next promise?', // Ask
  'low', 'medium', 'high', 'no history used', 'no memories found, press Sync memory', 'no history yet, so this uses what worked for similar customers', // the server
  'Before the bill is due', 'Late, no promise missed', 'After one missed promise', 'After two or more missed promises', // lessons.js
  'Instalment plan', 'Phone call', 'Evening call', 'UPI link', 'GST invoice copy', 'Saturday reminder', 'Afternoon message', 'Early-payment discount', 'Friendly reminder', 'WhatsApp reminder', 'SMS reminder', 'Delivery proof', // approaches
]) keys.add(word)
keys.delete('')

const missing = [...keys].filter((k) => !Object.hasOwn(HI, k))
if (process.argv.includes('--list')) console.log(missing.join('\n'))
else {
  assert.deepEqual(missing, [], 'these have no Hindi')
  const blanks = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join()
  const unused = Object.keys(HI).filter((k) => !keys.has(k))
  assert.deepEqual(unused, [], 'nothing shows these any more')
  for (const [en, hi] of Object.entries(HI)) {
    assert.equal(blanks(hi), blanks(en), `the blanks differ: ${en}`)
  }

  assert.equal(lang, 'en', 'English unless the owner chooses Hindi')
  assert.equal(t('{n} days', { n: 3 }), '3 days')
  assert.equal(inHindi('Sanjay’s own words'), 'Sanjay’s own words', 'what has no translation stays as it is')
  assert.deepEqual(pieces('Ask for {amount}', { amount: 5 }), ['Ask for ', 5, ''])
  assert.equal(formatDate('2027-01-05'), englishDate('2027-01-05'))

  // A Hindi message still works with the code that reads messages.
  const script = inHindi('Call script: "Hi {name}, I\'m calling about the {due}. Which day can you send it?"')
  assert.ok(callScript(script), 'a Hindi call script is still known as a call')
  assert.equal(askFor({ message: inHindi('Hi {name}, to make this easier, could you pay {half} now and the rest in 15 days?').replace('{half}', rupees(2500)) }, 9000), 2500)
  const fresh = { name: 'Asha', events: [], invoices: [{ id: 'A', amount: 10, paid: 0, due_date: '2026-01-01' }] }
  assert.equal(approachOf(advise(fresh, '2026-02-01', true)), 'Send a standard reminder', 'saved under its English name')
  console.log(`Language checks passed. ${keys.size} sentences in Hindi.`)
}
