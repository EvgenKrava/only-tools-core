import { Icon } from './icons'
import { LOCALE, useT } from './i18n'
import { Bars, PeopleNote, PeopleNumbers, Stat } from './parts'
import { Link } from './router'
import { usd, type Stats } from './snapshot'
import { accentOf } from './types'

/** The apps being developed come first, the shared part last; the rest are kept for personal use. */
const rank = (id: string) => (['carlog', 'moneylog'].includes(id) ? 0 : id === 'core' ? 2 : 1)

export function Overview({ stats: { snap, error, note, busy, refresh } }: { stats: Stats }) {
  const { t, lang } = useT()
  const num = (n: number) => n.toLocaleString(LOCALE[lang])

  const header = (
    <header className="ot-header">
      <h1 className="ot-h2">{t('overview')}</h1>
      {snap && <button className="ot-btn ot-btn--sm ot-btn--outline" onClick={refresh} disabled={busy}>{busy ? t('refreshing') : t('refresh')}</button>}
    </header>
  )
  if (!snap) return <>{header}<div className="ot-content">{error ? <p className="err">{error}</p> : <p className="ot-text">{t('loading')}</p>}</div></>

  const { cost, budget, people } = snap
  const used = budget ? Math.min(100, (cost.monthToDate / budget) * 100) : 0
  const forecastOver = cost.forecast !== null && budget > 0 && cost.forecast > budget
  const totalUsers = snap.apps.reduce((s, a) => s + (a.users ?? 0), 0)

  return (
    <>
      {header}
      <div className="ot-content">
        <p className="ot-caption">{t('updated', { when: new Date(snap.generatedAt).toLocaleString(LOCALE[lang]) })}{note ? ` · ${note}` : ''}</p>

        <h2 className="ot-h3">{t('apps')}</h2>
        <div className="tg-group">
          {[...snap.apps].sort((x, y) => rank(x.id) - rank(y.id)).map((a) => {
            const p = people?.byApp[a.id]
            return (
              <Link key={a.id} to={`/apps/${a.id}`} className="tg-row" data-app={accentOf(a.id)}>
                <span className="tg-row__icon"><Icon name={a.id} /></span>
                <span className="tg-row__body">
                  <span className="tg-row__head">
                    <b className="tg-row__title">{a.name}</b>
                    {a.errors7d > 0 && <span className="ot-chip ot-chip--bad">{t('errors7d', { n: num(a.errors7d) })}</span>}
                    <Icon name="next" />
                  </span>
                  {p && <PeopleNumbers p={p} />}
                </span>
              </Link>
            )
          })}
        </div>
        {people ? <PeopleNote people={people} /> : <p className="tg-note">{t('peopleMissing')}</p>}

        {snap.sites && (
          <>
            <h2 className="ot-h3" style={{ marginTop: 8 }}>{t('sites')}</h2>
            <div className="tg-group">
              {[...snap.sites].sort((x, y) => y.people30d - x.people30d).map((s) => (
                <a key={s.id} className="tg-row" href={`https://${s.host}`} target="_blank" rel="noreferrer">
                  <span className="tg-row__body">
                    <span className="tg-row__head"><b className="tg-row__title">{s.name}</b></span>
                    <span className="tg-row__nums">
                      <span><b>{s.since ? num(s.people7d) : '—'}</b><small>{t('siteWeek', { n: num(s.peoplePrev7d) })}</small></span>
                      <span><b>{s.since ? num(s.people30d) : '—'}</b><small>{t('siteMonth')}</small></span>
                      <span><b>{usd(cost.byApp[s.id === 'onlytools' ? 'core' : s.id]?.monthToDate ?? 0)}</b><small>{t('siteCost')}</small></span>
                    </span>
                    {Object.entries(s.events30d ?? {}).length > 0 && (
                      <span className="ot-caption">{t('siteMonth')}: {Object.entries(s.events30d!).map(([name, n]) => `${name} ${num(n)}`).join(' · ')}</span>
                    )}
                  </span>
                </a>
              ))}
            </div>
            <p className="tg-note">{t('sitesHint')}</p>
          </>
        )}

        <h2 className="ot-h3" style={{ marginTop: 8 }}>{t('costs')}</h2>
        <div className="ot-grid">
          <div className="ot-card" data-app="hub">
            <span className="ot-label">{t('awsMonth')}</span>
            <div className="ot-stat">
              <span className="ot-stat__value">{usd(cost.monthToDate)}</span>
              <span className="ot-stat__unit">{t('ofBudget', { budget: usd(budget) })}</span>
            </div>
            <div className="ot-progress"><i style={{ ['--p' as string]: `${used}%` }} /></div>
            <div className="inline">
              {cost.forecast !== null && <span className={`ot-chip ${forecastOver ? 'ot-chip--bad' : 'ot-chip--good'}`}>{t('forecast', { v: usd(cost.forecast) })}</span>}
              <span className="ot-chip ot-chip--neutral">{t('lastMonth', { v: usd(cost.lastMonth) })}</span>
            </div>
          </div>

          <div className="ot-card" data-app="hub">
            <span className="ot-label">{t('dailyCost')}</span>
            <Bars values={cost.daily.map((d) => d.amount)} highlightLast label={t('dailyCostAria')} />
            <span className="ot-caption">{t('costLag')}</span>
          </div>

          {cost.byApp.other && (
            <div className="ot-card" data-app="hub">
              <span className="ot-label">{t('shared')}</span>
              <Stat value={usd(cost.byApp.other.monthToDate)} unit={t('sharedUnit')} />
            </div>
          )}

          <div className="ot-card" data-app="hub">
            <span className="ot-label">{t('accounts')}</span>
            <div className="ot-stat"><span className="ot-stat__value">{num(totalUsers)}</span><span className="ot-stat__unit">{t('accountsUnit')}</span></div>
          </div>
        </div>
      </div>
    </>
  )
}
