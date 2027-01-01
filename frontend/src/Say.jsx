// A translated sentence with something bold or clickable inside, and the switch between the two languages.
import { Fragment, createElement } from 'react'
import { choose, hindi, pieces } from './i18n.js'

export const Say = ({ text, ...values }) => createElement(Fragment, null, ...pieces(text, values))

export function Tongue() {
  const change = () => {
    choose(hindi ? 'en' : 'hi')
    window.location.reload()
  }
  return <button type="button" className="tongue" lang={hindi ? 'en' : 'hi'} onClick={change}>{hindi ? 'English' : 'हिन्दी'}</button>
}
