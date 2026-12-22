import { Icon } from './icons'
import { LOCALE, useT } from './i18n'
import { BackHeader, Bars, PeopleNote, PeopleNumbers, Stat } from './parts'
import { Link } from './router'
import { usd, type Stats } from './snapshot'
import { APPS, accentOf } from './types'

const STARTED = { carlog: 'startedCarlog', gighunter: 'startedGighunter', foodlog: 'startedFoodlog', moneylog: 'startedMoneylog', assistant: 'startedAssistant' } as const

/** Everything about one app: its people, load, cost, errors and a link to the app itself. */
export function AppPage({ id, stats: { snap, error } }: { id: string | null; stats: Stats }) {
  const { t, lang } = useT()
  const num = (n: number) => n.toLocaleString(LOCALE[lang])
  const info = APPS.find((a) => a.id === id)
  const a = snap?.apps.find((x) => x.id === id)
  const title = a?.name ?? info?.name ?? t('apps')

  if (!a) return (
    <>
      <BackHeader parent="/" title={title} />
      <div className="ot-content">{error ? <p className="err">{error}</p> : <p className="ot-text">{t(snap ? 'noAppData' : 'loading')}</p>}</div>
    </>
  )

  const people = snap!.people
  const p = people?.byApp[a.id]
  const cost = snap!.cost.byApp[a.id]
  return (
    <>
      <BackHeader parent="/" title={title} />
      <div className="ot-content" data-app={accentOf(a.id)}>
        <div className="tg-group">
          {info && (
            <a className="tg-row" href={info.url} target="_blank" rel="noopener">
              <span className="tg-row__icon"><Icon name={a.id} /></span>
              <span className="tg-row__body"><span className="tg-row__head"><b className="tg-row__title">{t('openApp')}</b><Icon name="external" /></span></span>
            </a>
          )}
          <Link className="tg-row" to={`/errors?app=${a.id}`}>
            <span className="tg-row__icon tg-row__icon--bad"><Icon name="alert" /></span>
            <span className="tg-row__body"><span className="tg-row__head">
              <b className="tg-row__title">{t('errors')}</b>
              <span className={`ot-chip ${a.errors7d ? 'ot-chip--bad' : 'ot-chip--good'}`}>{a.errors7d ? t('errors7d', { n: num(a.errors7d) }) : t('noErrors')}</span>
              <Icon name="next" />
            </span></span>
          </Link>
        </div>

        {p && (
          <>
            <h2 className="ot-h3">{t('people')}</h2>
            <div className="ot-card">
              <PeopleNumbers p={p} />
              <span className="ot-caption">{t(STARTED[a.id as keyof typeof STARTED])}</span>
            </div>
            <PeopleNote people={people!} />
          </>
        )}

        <h2 className="ot-h3">{t('loadAndCost')}</h2>
        <div className="ot-card">
          <div className="stats">
            {a.users !== null && <Stat value={num(a.users)} unit={t('usersUnit')} />}
            {a.legacyUsers !== null && <Stat value={num(a.legacyUsers)} unit={t('ownSignIn')} />}
            <Stat value={num(a.invocations7d)} unit={t('requests7d')} />
            <Stat value={cost ? usd(cost.monthToDate) : '—'} unit={t('thisMonth')} />
          </div>
          <Bars values={a.daily} label={t('requestsAria', { app: a.name })} />
          <span className="ot-caption">{t('requestsDaily')}</span>
        </div>
      </div>
    </>
  )
}
