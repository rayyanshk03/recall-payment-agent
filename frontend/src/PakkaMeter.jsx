// A dial from hawa (hot air) to pakka, with the promise translated underneath.
import { GRACE, means, pakka } from './pakka.js'
import { t } from './i18n.js'

export default function PakkaMeter({ customer, today }) {
  const meter = pakka(customer, today)
  if (!meter)
    return (
      <section className="pakka new">
        <div>
          <h3>{t('Pakka Meter: too early to say')}</h3>
          <p>{t('No day {name} promised has passed yet. The meter starts with the first one.', { name: customer.name.split(' ')[0] })}</p>
        </div>
      </section>
    )
  return (
    <section className="pakka">
      <svg viewBox="0 0 220 128" role="img" aria-label={t('Pakka Meter: {word}, {score} out of 100', { word: t(meter.word), score: meter.score })}>
        <path className="hawa" d="M20 112 A90 90 0 0 1 61 36" />
        <path className="kaccha" d="M69 31 A90 90 0 0 1 151 31" />
        <path className="solid" d="M159 36 A90 90 0 0 1 200 112" />
        <path className="needle" d="M104 112 L110 40 L116 112 Z" style={{ transform: `rotate(${-78 + meter.score * 1.56}deg)` }} />
        <circle cx="110" cy="112" r="12" />
      </svg>
      <div aria-live="polite">
        <small>{t('Pakka Meter')}</small>
        <h3>{t(meter.word)}</h3>
        <p>{means(customer, today)}</p>
        <small>{t(meter.count === 1 ? '{score}%: the share of the money that came within {days} days, before a new promise was needed. Averaged over {n} promise.' : '{score}%: the share of the money that came within {days} days, before a new promise was needed. Averaged over {n} promises.', { score: meter.score, days: GRACE, n: meter.count })}</small>
      </div>
    </section>
  )
}
