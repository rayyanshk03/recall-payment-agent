// Run: node src/sale.test.mjs
import assert from 'node:assert/strict'
import { readSale, sound, usualDays } from './sale.js'

const person = (id, name, business = name) => ({ id, name, business, events: [], invoices: [] })
const shop = [person('r', 'Ramesh Gupta', 'Gupta Store'), person('s', 'Sunita Sharma', 'Sharma Store'), person('p', 'प्रिया', 'प्रिया साड़ी'), person('k', 'Ravi Kumar')]
const today = '2027-01-01' // a Friday
const read = (line, list = shop) => readSale(line, list, today)
const is = (line, want, list) => {
  const got = read(line, list)
  for (const [key, value] of Object.entries(want)) {
    const found = key === 'who' ? (got.sure ? got.matches[0].id : got.matches.length ? '?' : 'new') : got[key]
    assert.deepEqual(found, value, `${line} → ${key}`)
  }
}

// The everyday lines, in each way of writing.
is('Ramesh 500 kal', { who: 'r', amount: 500, dueDate: '2027-01-02', item: '' })
is('रमेश 500 कल', { who: 'r', amount: 500, dueDate: '2027-01-02' })
is('रमेश को ५०० रुपये परसों', { who: 'r', amount: 500, dueDate: '2027-01-03' })
is('ramesh ji ka 500 parso tak', { who: 'r', amount: 500, dueDate: '2027-01-03' })
is('500 Ramesh kal', { who: 'r', amount: 500 })
is('kal ramesh 500', { who: 'r', amount: 500, dueDate: '2027-01-02' })
is('priya 1200 10 din', { who: 'p', amount: 1200, dueDate: '2027-01-11' })
is('Ramesh 500', { who: 'r', amount: 500, dueDate: '' })
is('Ramesh', { who: 'r', amount: null })
is('', { name: '', amount: null })

is('मोहन लाल 500 कल', { who: 'm' }, [person('m', 'Mohan Lal')])

// Money.
for (const [said, amount] of [['₹1,50,000', 150000], ['Rs500', 500], ['rs. 500', 500], ['500/-', 500], ['2.5k', 2500], ['5 hazar', 5000], ['5 हज़ार', 5000], ['1.5 lakh', 150000], ['99.50', 99.5], ['5 sau', 500], ['500rs', 500]])
  is(`Ramesh ${said} kal`, { who: 'r', amount, dueDate: '2027-01-02' })
is('Ramesh 2 shirt 500 kal', { who: 'r', amount: 500, item: '2 shirt' })
is('Ramesh 50 kg rs 20', { who: 'r', amount: 20 })
is('Ramesh 5kg 300 kal', { who: 'r', amount: 300, item: '5kg' })
is('Ramesh 0 kal', { amount: null })
is('Ramesh 500 chawal', { who: 'r', amount: 500, item: 'chawal' })

// Days.
for (const [said, dueDate] of [
  ['aaj', today], ['today', today], ['tomorrow', '2027-01-02'], ['monday', '2027-01-04'], ['Friday', '2027-01-08'], ['shanivar', '2027-01-02'], ['शनिवार', '2027-01-02'], ['somwar', '2027-01-04'],
  ['20 jan', '2027-01-20'], ['20jan', '2027-01-20'], ['20 जनवरी', '2027-01-20'], ['Jan 20', '2027-01-20'], ['20/1', '2027-01-20'], ['20/01/27', '2027-01-20'], ['20-1-2027', '2027-01-20'], ['2027-01-20', '2027-01-20'],
  ['20 tarikh', '2027-01-20'], ['20 तारीख', '2027-01-20'], ['5th', '2027-01-05'], ['1 hafte', '2027-01-08'], ['ek hafta', '2027-01-08'], ['do hafte', '2027-01-15'], ['दो हफ़्ते', '2027-01-15'], ['2 weeks', '2027-01-15'],
  ['15 days', '2027-01-16'], ['15 दिन में', '2027-01-16'], ['next week', '2027-01-08'], ['agle hafte', '2027-01-08'], ['1 mahine', '2027-02-01'], ['next month', '2027-02-01'], ['month end', '2027-01-31'],
  // Old debts, the first thing a new shop types in.
  ['pichle somvar', '2026-12-28'], ['last friday', '2026-12-25'], ['पिछले सोमवार', '2026-12-28'], ['pichle hafte', '2026-12-25'], ['last month', '2026-12-01'], ['पिछले महीने', '2026-12-01'], ['yesterday', '2026-12-31'],
  ['10 din pehle', '2026-12-22'], ['10 दिन पहले', '2026-12-22'], ['2 hafte purana', '2026-12-18'], ['do mahine pehle', '2026-11-01'], ['10 days ago', '2026-12-22'], ['20 dec', '2026-12-20'], ['20 दिसंबर', '2026-12-20'], ['20/12', '2026-12-20'], ['20 dec 2027', '2027-12-20'],
]) is(`Ramesh 500 ${said}`, { who: 'r', amount: 500, dueDate, item: '' })
assert.equal(readSale('Ramesh 500 1 month', shop, '2027-01-31').dueDate, '2027-02-28', 'February is short')
assert.equal(readSale('Ramesh 500 20/1', shop, '2027-01-25').dueDate, '2027-01-20', 'five days late, not a year away')
assert.equal(readSale('Ramesh 500 10/1', shop, '2026-12-25').dueDate, '2027-01-10')
assert.equal(readSale('Ramesh 500 10 jan', shop, '2026-12-25').dueDate, '2027-01-10')
is('Ramesh 500 31/2', { dueDate: '' })

// People. Anything unclear is asked, never guessed.
is('Ramesh Kumar 500 kal', { who: '?', name: 'Ramesh Kumar' })
is('Store 500', { who: '?' })
is('Sunitha 500', { who: '?', name: 'Sunitha' }) // a near spelling may be the same person
is('Gupta Store 500', { who: 'r' })
is('Ramesh 500', { who: '?' }, [...shop, person('r2', 'Ramesh Agarwal')])
is('Ramesh Agarwal 500', { who: 'r2' }, [...shop, person('r2', 'Ramesh Agarwal')])
is('Mohan Lal 9876543210 700 kal', { who: 'new', name: 'Mohan Lal', phone: '9876543210', amount: 700, item: '' })
is('मोहन 700 कल', { who: 'new', name: 'मोहन', amount: 700 })
is('Someone 98765 43210 700', { who: 'r3' }, [...shop, { ...person('r3', 'Ramesh Jain'), phone: '+91 9876543210' }])
is('Salim bhai 700', { who: 'new', name: 'Salim bhai' })

for (const [a, b] of [['Ramesh', 'रमेश'], ['Sunita', 'सुनीता'], ['Shaikh', 'शेख'], ['Vijay', 'विजय'], ['Farah', 'फ़राह'], ['Priya', 'प्रिया'], ['Asha', 'आशा'], ['Lal', 'लाल'], ['Mamta', 'ममता'], ['Munna', 'मुन्ना'], ['Rajju', 'रज्जू']]) assert.equal(sound(a), sound(b), a)
for (const [a, b] of [['Ram', 'रीमा'], ['Usha', 'आशा'], ['Ramu', 'रमा']]) assert.notEqual(sound(a), sound(b), a)

assert.equal(usualDays(undefined), 15)
assert.equal(usualDays({ invoices: [{ terms_days: 30 }] }), 30)
assert.equal(usualDays({ invoices: [{ terms_days: 0 }] }), 15)
console.log('Sale checks passed.')
