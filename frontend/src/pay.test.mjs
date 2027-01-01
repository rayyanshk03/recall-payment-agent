import assert from 'node:assert/strict'
import { askFor, entry, isUpi, payLink, readLink, upiUri } from './pay.js'

for (const ok of ['asha@okaxis', '9876543210@ybl', 'asha.sarees-1@okhdfcbank', 'Q12345@paytm']) assert(isUpi(ok), ok)
for (const no of ['', 'asha', 'asha@gmail.com', 'asha @ybl', '@ybl', 'a@b@c', 'asha@ybl&am=1', '9876543210', 'asha@9bank']) assert(!isUpi(no), no)

const origin = 'https://shop.example'
const link = payLink({ origin, upi: 'asha@okaxis', shop: 'Asha & Sons #1', amount: 31000, bill: 'INV-1042' })
assert(link.startsWith('https://shop.example/pay.html#'))
assert(!/\s/.test(link), 'WhatsApp cuts a link at a space')
assert.deepEqual(readLink(new URL(link).hash), { demo: false, upi: 'asha@okaxis', shop: 'Asha & Sons #1', amount: 31000, bill: 'INV-1042' })
assert.equal(upiUri(readLink(new URL(link).hash)), 'upi://pay?pa=asha@okaxis&pn=Asha%20%26%20Sons%20%231&am=31000.00&cu=INR&tn=Bill%20INV%201042')
assert.equal(readLink(new URL(payLink({ origin, upi: 'a1@ybl', shop: 'दुकान', amount: 99.5 })).hash).shop, 'दुकान')

// No link rather than a wrong one.
for (const amount of [0, -5, '', 'abc', NaN, 1e12]) assert.equal(payLink({ origin, upi: 'asha@okaxis', shop: 'A', amount }), '')
assert.equal(payLink({ origin, upi: 'asha@gmail.com', shop: 'A', amount: 5 }), '')
for (const hash of ['', '#to=asha@okaxis&shop=A', '#to=asha@okaxis&rs=5', '#to=x&shop=A&rs=5', '#to=asha@okaxis&shop=A&rs=-5', '#to=asha@okaxis&shop=A&rs=1e5'])
  assert.equal(readLink(hash), null, hash)

// The demo never names anybody who could be paid.
const demo = readLink(new URL(payLink({ origin, demo: true, upi: 'asha@okaxis', shop: 'Mauli', amount: 10 })).hash)
assert.equal(demo.demo, true)
assert.equal(demo.upi, '')
assert.equal(readLink('#demo=1&to=asha@okaxis&shop=A&rs=5').upi, '')

assert.equal(askFor({ amount: 31000, message: 'Rs 62,000 is due' }, 62000), 31000)
assert.equal(askFor({ message: 'could you pay ₹31,000 now and the rest of the ₹62,000' }, 62000), 31000)
assert.equal(askFor({ message: 'you missed Rs. 90,000 last year' }, 62000), 62000)
assert.equal(askFor({ amount: null, message: 'Any news?' }, 62000), 62000)
assert.equal(entry('Sent: hi', ' (link)'), 'Sent: hi (link)')
assert.equal(entry('x'.repeat(900), ' (link)').length, 500)
assert(entry('x'.repeat(900), ' (link)').endsWith(' (link)'))
console.log('Payment links hold up.')
