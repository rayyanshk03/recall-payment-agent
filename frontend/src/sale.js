// Reads one typed line, "Ramesh 500 kal" or "रमेश 500 कल", into a sale on credit. Nothing leaves this phone.
import { addDays, dayMeant } from './whatsapp.js'
import { readDate, tidyPhone } from './people.js'

const DAYS_TO_PAY = 15 // when no day is given and the customer has no usual one

// Hindi words that carry a meaning, in the spelling the patterns below use.
const WORDS = {
  aaj: 'आज', kal: 'कल', parso: 'परसों|परसो', din: 'दिन|दिनों', hafte: 'हफ्ते|हफ्ता|हफ्तों', mahine: 'महीने|महीना|महीनों', agle: 'अगले', pichle: 'पिछले|पिछला', pehle: 'पहले|पुराना|पुराने', tarikh: 'तारीख',
  hazar: 'हजार', lakh: 'लाख', sau: 'सौ', rs: 'रुपये|रुपए|रुपया|रूपये|रु|रू',
  ek: 'एक', do: 'दो', teen: 'तीन', char: 'चार', paanch: 'पांच|पाँच', das: 'दस', pandrah: 'पंद्रह|पन्द्रह', bees: 'बीस',
  monday: 'सोमवार', tuesday: 'मंगलवार', wednesday: 'बुधवार', thursday: 'गुरुवार|गुरूवार', friday: 'शुक्रवार', saturday: 'शनिवार', sunday: 'रविवार|इतवार',
  jan: 'जनवरी', feb: 'फरवरी', mar: 'मार्च', apr: 'अप्रैल', may: 'मई', jun: 'जून', jul: 'जुलाई', aug: 'अगस्त', sep: 'सितंबर|सितम्बर', oct: 'अक्टूबर|अक्तूबर', nov: 'नवंबर|नवम्बर', dec: 'दिसंबर|दिसम्बर',
}
// A letter such as फ may carry a dot below it, or not.
const dotted = (s) => s.replace(/[कखगजडढफ]/g, '$&\u093c?')
const HINDI = Object.entries(WORDS).map(([word, hindi]) => [new RegExp(`(?<![\\u0900-\\u097f])(?:${dotted(hindi)})(?![\\u0900-\\u097f])`, 'g'), ` ${word} `])

const COUNT = { ek: 1, do: 2, teen: 3, char: 4, paanch: 5, das: 10, pandrah: 15, bees: 20, one: 1, two: 2, three: 3 }
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const WEEKDAYS = { monday: 'mon|somvar|somvaar|somwar', tuesday: 'tue|tues|mangalvar|mangalvaar|mangalwar', wednesday: 'wed|budhvar|budhvaar|budhwar', thursday: 'thu|thurs|guruvar|guruvaar|guruwar', friday: 'fri|shukravar|shukravaar|shukrawar|shukarwar', saturday: 'sat|shanivar|shanivaar|shaniwar', sunday: 'sun|ravivar|ravivaar|raviwar|itvar|itvaar|itwar|itwaar' }

const addMonths = (date, n) => {
  const [y, m, d] = date.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
// A day with no year is the nearest one. In January, "20 dec" is a bill that is already late, not one for next winter.
const nearest = (date, today) => (date && addMonths(today, 6) < date ? addMonths(date, -12) : date)
const shortDate = (words, today) => {
  const [d, m, y] = words.split(/[-/.]/)
  const year = Number(today.slice(0, 4))
  if (y) return readDate(words)
  const here = readDate(`${d}/${m}/${year}`)
  if (!here) return here
  return here < addMonths(today, -6) ? readDate(`${d}/${m}/${year + 1}`) : nearest(here, today)
}
const inUnits = (words, today, way = 1) => {
  const [, count, unit] = /^(\w+?)\s*(din|day|haft|week|mahin|month)/i.exec(words)
  const n = (COUNT[count.toLowerCase()] ?? Number(count)) * way
  return /mahin|month/i.test(unit) ? addMonths(today, n) : addDays(today, /haft|week/i.test(unit) ? n * 7 : n)
}
const weekday = (words, today) => {
  const said = words.toLowerCase().split(/\s+/).at(-1)
  return dayMeant(Object.entries(WEEKDAYS).find(([, other]) => other.split('|').includes(said))?.[0] ?? said, today)
}
// "last Monday" is never today.
const lastWeekday = (words, today) => {
  const day = addDays(weekday(words, today), -7)
  return day < today ? day : addDays(day, -7)
}
const said = (pattern) => new RegExp(`(?<![\\w\\u0900-\\u097f])(?:${pattern})(?![\\w\\u0900-\\u097f])`, 'i')
// Most exact first. Each finds the words for a day, and says which day.
const UNITS = `(?:\\d{1,3}|${Object.keys(COUNT).join('|')})\\s*(?:dino?|days?|haft[ae]|hafto|weeks?|mahin[ae]|months?)`
const LAST = '(?:pichh?l[aei]|last)'
const DAY_NAMES = Object.entries(WEEKDAYS).flat().join('|')
const WHEN = [
  [said(`${UNITS}\\s+(?:pehl?e|pahl?e|ago|puran[aei])`), (w, today) => inUnits(w, today, -1)],
  [said(`${LAST}\\s+(?:haft[ae]|week)`), (_, today) => addDays(today, -7)],
  [said(`${LAST}\\s+(?:mahin[ae]|month)`), (_, today) => addMonths(today, -1)],
  [said(`${LAST}\\s+(?:${DAY_NAMES})`), lastWeekday],
  [said('yesterday'), (_, today) => addDays(today, -1)],
  [said('month\\s+end|mahin[ae]\\s+ke\\s+(?:end|aakhir|akhir)'), (_, today) => dayMeant('month end', today)],
  [said('\\d{4}-\\d{1,2}-\\d{1,2}'), readDate],
  [said('\\d{1,2}([-/.])\\d{1,2}\\1(?:\\d{4}|\\d{2})|\\d{1,2}[-/]\\d{1,2}'), shortDate],
  [said(`\\d{1,2}(?:st|nd|rd|th)?\\s*(?:of\\s+)?${MONTH}(?:,?\\s+20\\d{2})?|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+20\\d{2})?`), (w, today) => {
    const day = dayMeant(w.replace(/^(\d+)(?=[a-z]{3})(?!st|nd|rd|th)/i, '$1 ').replace(/\s+/g, ' '), today)
    return /20\d{2}/.test(w) ? day : nearest(day, today)
  }],
  [said('\\d{1,2}(?:st|nd|rd|th|\\s*(?:tarikh|tareekh|taarikh))'), (w, today) => dayMeant(w.replace(/\s*(tarikh|tareekh|taarikh)/i, ' tarikh'), today)],
  [said(UNITS), (w, today) => inUnits(w, today)],
  [said('(?:agle|next)\\s+(?:haft[ae]|week)'), (_, today) => addDays(today, 7)],
  [said('(?:agle|next)\\s+(?:mahin[ae]|month)'), (_, today) => addMonths(today, 1)],
  [said('day after tomorrow|pars[ou]n?'), (_, today) => addDays(today, 2)],
  [said('kal|tomorrow|tmrw'), (_, today) => addDays(today, 1)],
  [said('aaj|today'), (_, today) => today],
  [said(`(?:(?:agle|next)\\s+)?(?:${DAY_NAMES})`), weekday],
]

const TIMES = { k: 1000, hazar: 1000, hazaar: 1000, hajar: 1000, thousand: 1000, lakh: 100000, lac: 100000, sau: 100, hundred: 100 }
const RUPEES = 'rs|rupees?|rupa?ye|rupay'
const MONEY = new RegExp(`(₹|(?<![a-z])(?:rs\\.?|inr))?\\s*(?<![\\w.])(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${Object.keys(TIMES).join('|')})?(?!\\d|(?!(?:${RUPEES})(?![a-z]))[a-z])(\\s*/-|\\s*(?:${RUPEES})(?![a-z]))?`, 'gi')

// The number marked as money, or else the largest: "2 shirt 500" is ₹500.
function findMoney(text) {
  const all = [...text.replace(/(₹|\brs\.?|\binr)(?=\d)/gi, '$1 ').matchAll(MONEY)]
    .map((m) => ({ words: m[0], at: m.index, value: Math.round(Number(m[2].replace(/,/g, '')) * (TIMES[m[3]?.toLowerCase()] ?? 1) * 100) / 100, marked: !!(m[1] || m[3] || m[4]) }))
    .filter((m) => m.value > 0)
  const marked = all.filter((m) => m.marked)
  return (marked.length ? marked : all).sort((a, b) => b.value - a.value)[0]
}

const FILLER = /^(?:ka|ke|ki|ko|ne|se|to|udhaa?r|udhari|credit|bill|sale|sold|diya|diye|liya|liye|tak|pe|par|dega|degi|denge|dene|dunga|by|on|due|for|mein|me|baad|after|in|rs|₹|hai|का|के|की|को|ने|से|उधार|बिल|दिया|दिए|लिया|लिए|तक|पर|देगा|देगी|देंगे|में|बाद|है)[.,]?$/i
const POLITE = /^(?:ji|bhai|bhaiya|जी|भाई|भैया)$/i

// A rough sound of a word, the same for Ramesh and रमेश: its consonants, and the vowel it starts or ends with.
const SOUND = { क: 'k', ख: 'k', ग: 'g', घ: 'g', ङ: 'n', च: 'c', छ: 'c', ज: 'j', झ: 'j', ञ: 'n', ट: 't', ठ: 't', ड: 'd', ढ: 'd', ण: 'n', त: 't', थ: 't', द: 'd', ध: 'd', न: 'n', प: 'p', फ: 'f', ब: 'b', भ: 'b', म: 'm', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'v', श: 's', ष: 's', स: 's', 'ं': 'n', 'ँ': 'n', अ: 'A', आ: 'A', ऐ: 'A', औ: 'A', इ: 'I', ई: 'I', ए: 'I', उ: 'U', ऊ: 'U', ओ: 'U', 'ा': 'A', 'ि': 'I', 'ी': 'I', 'े': 'I', 'ै': 'A', 'ु': 'U', 'ू': 'U', 'ो': 'U', 'ौ': 'A' }
const isHindi = (word) => /[\u0900-\u097f]/.test(word)
export function sound(word) {
  const letters = isHindi(word)
    ? [...word.normalize('NFC')].map((c) => (c === '\u094d' ? '+' : SOUND[c] ?? '')).join('').replace(/(.)\+\1/g, '$1').replace(/\+/g, '')
    : word.toLowerCase().replace(/ph/g, 'f').replace(/ch/g, '1').replace(/[cq]/g, 'k').replace(/1/g, 'c').replace(/x/g, 'ks').replace(/z/g, 'j').replace(/w/g, 'v').replace(/h/g, '')
      .replace(/[a]/g, 'A').replace(/[ie]/g, 'I').replace(/[uo]/g, 'U').replace(/[^a-zAIU]/g, '').replace(/([a-z])\1+/g, '$1')
  return letters.replace(/(?<=.)[AIU]+(?=[^AIU])/g, '').replace(/([AIU])[AIU]+/g, '$1')
}

const wordsOf = (text) => text.toLowerCase().split(/[\s.,&()-]+/).filter(Boolean)

// Who is meant? `sure` only when every word fits one customer and nobody else.
export function whoIs(name, customers) {
  const typed = wordsOf(name).filter((w) => !POLITE.test(w))
  if (!typed.length) return { matches: [], sure: false }
  const scored = customers.map((customer) => {
    const own = wordsOf(`${customer.name} ${customer.business}`)
    let score = 0, all = true
    for (const word of typed) {
      const alike = (w) => sound(w).length > 1 && sound(w) === sound(word)
      if (own.includes(word) || own.some((w) => isHindi(w) !== isHindi(word) && alike(w))) score += 1
      else {
        all = false // a near spelling is offered, never assumed
        if (own.some(alike)) score += 0.5
      }
    }
    return { customer, score, all }
  }).filter((m) => m.score > 0).sort((a, b) => b.score - a.score)
  const full = scored.filter((m) => m.all)
  return { matches: (full.length ? full : scored).slice(0, 4).map((m) => m.customer), sure: full.length === 1 }
}

// The day this customer usually gets, from their last bill.
export const usualDays = (customer) => {
  const days = customer?.invoices.at(-1)?.terms_days
  return days > 0 && days <= 90 ? days : DAYS_TO_PAY
}

// Returns { name, amount, dueDate, phone, item, matches, sure }. What is not in the line comes back empty.
export function readSale(line, customers, today) {
  let text = line.normalize('NFC').replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966)
  const CUT = ' | '
  let phone = ''
  text = text.replace(/(?<![\d,.])(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/, (found) => { phone = tidyPhone(found); return CUT })
  for (const [pattern, word] of HINDI) text = text.replace(pattern, word)

  let dueDate = ''
  for (const [pattern, day] of WHEN) {
    const found = text.match(pattern)
    dueDate = found ? day(found[0], today) || '' : ''
    if (!dueDate) continue
    text = text.slice(0, found.index) + CUT + text.slice(found.index + found[0].length)
    break
  }

  text = text.replace(/(₹|\brs\.?|\binr)(?=\d)/gi, '$1 ')
  const money = findMoney(text)
  if (money) text = text.slice(0, money.at) + CUT + text.slice(money.at + money.words.length)

  const parts = text.split('|').map((p) => p.split(/\s+/).filter((w) => w && !FILLER.test(w))).filter((p) => p.length)
  const first = parts.shift() ?? []
  // "Ramesh 2 shirt": the name ends where a count begins.
  const count = first.findIndex((w, i) => i > 0 && /^\d/.test(w))
  const name = (count > 0 ? first.slice(0, count) : first).join(' ').replace(/[,.:;-]+$/, '').slice(0, 80)
  const item = [...(count > 0 ? first.slice(count) : []), ...parts.flat()].join(' ').slice(0, 80)
  const known = phone && customers.find((c) => tidyPhone(c.phone).slice(-10) === phone.slice(-10))
  return { name, amount: money?.value ?? null, dueDate, phone, item, ...(known ? { matches: [known], sure: true } : whoIs(name, customers)) }
}
