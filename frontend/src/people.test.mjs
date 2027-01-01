// Run: node src/people.test.mjs
import assert from 'node:assert/strict'
import { readDate, readRows, tidyContacts, whatsapp } from './people.js'

for (const [text, date] of Object.entries({
  '2026-12-20': '2026-12-20', '20/12/2026': '2026-12-20', '5-1-27': '2027-01-05', '20.12.2026': '2026-12-20', '20 Dec 2026': '2026-12-20', '1-January-2027': '2027-01-01',
  '31/02/2026': '', '12/20/2026': '', tomorrow: '', '': '', '20 Xyz 2026': '', '29/02/2028': '2028-02-29',
})) assert.equal(readDate(text), date, text)

const file = readRows('\uFEFFCustomer Name,Mobile No.,Amount Due,Due Date\r\nPriya,98765 43210,"₹25,000",20/12/2026\r\n"Shah, Arun",,Rs. 800,1-1-27\r\nNo Money,,,20/12/2026\r\nBad Date,,50,soon\r\n,,50,20/12/2026\r\n')
assert.deepEqual(file.rows, [
  { name: 'Priya', business: 'Priya', phone: '9876543210', amount: 25000, dueDate: '2026-12-20' },
  { name: 'Shah, Arun', business: 'Shah, Arun', phone: '', amount: 800, dueDate: '2027-01-01' },
])
assert.deepEqual(file.problems.map((p) => [p.line, p.wrong]), [[4, 'no amount'], [5, 'date "soon" not understood'], [6, 'no name']])
assert.deepEqual(readRows('name,city\nA,B').missing, ['amount', 'due_date'])
assert.deepEqual(readRows('').rows, [])

assert.deepEqual(tidyContacts([
  { name: ['Ramesh bhai'], tel: ['+91 98765 43210', '09876543210', '(022) 2345-6789'] },
  { name: [' '], tel: ['9812345678'] }, { name: [], tel: [] }, { tel: ['100'] }, { name: ['No number'] },
]), [{ name: 'Ramesh bhai', phones: ['+919876543210', '02223456789'] }, { name: '', phones: ['9812345678'] }, { name: 'No number', phones: [] }])
for (const n of ['98765 43210', '09876543210', '+91 98765-43210', '919876543210']) assert.equal(whatsapp(n), '919876543210', n)
assert.equal(whatsapp(undefined), '')
console.log('People checks passed.')
