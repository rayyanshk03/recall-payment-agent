// The page a customer opens from a message. Small and plain on purpose: it has to load on a slow phone.
import '@fontsource-variable/bricolage-grotesque'
import './pay.css'
import { renderSVG } from 'uqr'
import { readLink, upiUri } from './pay.js'

const main = document.getElementById('pay')
// Text goes in as text, never as HTML: anybody can write a link.
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}
const hindi = (text) => el('span', { lang: 'hi', textContent: text })

function show() {
  const bill = readLink(window.location.hash)
  if (!bill) {
    main.replaceChildren(el('h1', { textContent: 'This link is not complete' }), el('p', { textContent: 'Ask the shop to send it again.' }), el('p', {}, hindi('यह लिंक अधूरा है। दुकान से दोबारा भेजने को कहें।')))
    return
  }
  const { demo, upi, shop, amount } = bill
  const uri = demo ? window.location.href : upiUri(bill)
  const rupees = '₹' + amount.toLocaleString('en-IN')
  document.title = `Pay ${rupees} to ${shop}`

  const code = el('div', { className: 'code', role: 'img', ariaLabel: demo ? 'Example QR code' : `QR code to pay ${shop}` })
  code.innerHTML = renderSVG(uri, { border: 2 }) // drawn from the code's own squares, with no text in it

  const copied = el('small', { role: 'status' })
  const copy = el('button', { type: 'button', textContent: 'Copy UPI ID' })
  copy.onclick = () => navigator.clipboard.writeText(upi).then(() => { copied.textContent = 'Copied' }, () => { copied.textContent = 'Could not copy. Press and hold the ID instead.' })

  main.replaceChildren(
    el('header', {}, el('p', { textContent: `Pay ${shop}` }), el('h1', { textContent: rupees }), ...(bill.bill ? [el('p', { textContent: `Bill ${bill.bill}` })] : [])),
    ...(demo
      ? [el('p', { className: 'example', textContent: 'This is an example from the Recall demo. Nothing can be paid here.' })]
      : [el('a', { className: 'open', href: uri }, 'Open my UPI app', hindi('UPI ऐप खोलें'))]),
    el('section', {}, code, el('p', { textContent: demo ? 'A real bill shows the shop’s payment code here.' : 'Or scan this with any UPI app on another phone.' })),
    ...(demo ? [] : [
      el('section', { className: 'by-hand' }, el('p', { textContent: 'Did the app refuse? Pay this UPI ID yourself:' }), el('strong', { textContent: upi }), copy, copied),
      el('p', { className: 'check' }, `Check the name in your UPI app before you enter your PIN. It should be ${shop} or its owner.`, hindi('PIN डालने से पहले UPI ऐप में नाम ज़रूर जाँच लें।')),
      el('p', { textContent: 'After paying, tell the shop. This page cannot see your payment.' }),
    ]),
  )
}
window.addEventListener('hashchange', show)
show()
