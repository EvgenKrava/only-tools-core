import { useEffect, useRef, useState } from 'react'
import { api } from './auth'
import { LOCALE, useT } from './i18n'
import { navigate } from './router'
import { APPS, accentOf } from './types'

interface Alarm { name: string; app: string; state: string; reason?: string; updatedAt?: string; description?: string }
interface Entry { app: string; fn: string; time: string; message: string }
interface Result { hours: number; alarms: Alarm[]; entries: Entry[] }

const FILTERS = [...APPS.map(({ id, name }) => ({ id: id as string, name: name as string })), { id: 'core', name: 'Core' }]
const nameOf = (id: string) => FILTERS.find((a) => a.id === id)?.name ?? (id === 'other' ? 'Other' : id)
/** The API returns at most this many lines, over all apps together. */
const MAX_LINES = 100
const WINDOWS = [{ hours: 1, label: 'h1' }, { hours: 24, label: 'h24' }, { hours: 168, label: 'd7' }] as const

/** Strip the Lambda log prefix ("2026-…Z\t<request id>\tERROR\t") so the message itself is first. */
const clean = (m: string) => m.replace(/^\S+Z\t\S+\t(ERROR|WARN|INFO)\t/, '').trim()

/** app: show only this app (?app=carlog), null for all. */
export function Errors({ app }: { app: string | null }) {
  const [hours, setHours] = useState(24)
  const [data, setData] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const { t, lang } = useT()

  useEffect(() => {
    setLoading(true); setError('')
    api<Result>(`/errors?hours=${hours}`).then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false))
  }, [hours])

  useEffect(() => { setOpen(null) }, [app, data])
  // Arriving from an app page, its chip may be past the edge of the phone screen.
  const filters = useRef<HTMLDivElement>(null)
  useEffect(() => { filters.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [app])

  const alarms = data?.alarms.filter((a) => !app || a.app === app) ?? []
  const entries = data?.entries.filter((e) => !app || e.app === app) ?? []
  const firing = alarms.filter((a) => a.state === 'ALARM')
  const capped = data?.entries.length === MAX_LINES
  const period = t(WINDOWS.find((w) => w.hours === data?.hours)?.label ?? 'h24')
  const filter = (id: string | null, label: string) => (
    <button key={id ?? 'all'} className={`ot-chip filter${app === id ? '' : ' ot-chip--neutral'}`} data-app={id ? accentOf(id) : 'hub'} aria-pressed={app === id}
      onClick={() => navigate(id ? `/errors?app=${id}` : '/errors', { replace: true })}>{label}</button>
  )

  return (
    <>
      <header className="ot-header">
        <h1 className="ot-h2">{t('errors')}</h1>
        <div className="ot-segment" role="group" aria-label={t('timeWindow')}>
          {WINDOWS.map((w) => (
            <button key={w.hours} aria-pressed={hours === w.hours} onClick={() => setHours(w.hours)}>{t(w.label)}</button>
          ))}
        </div>
      </header>
      <div className="ot-content">
        <div className="filters" ref={filters} role="group" aria-label={t('apps')}>{filter(null, t('allApps'))}{FILTERS.map((a) => filter(a.id, a.name))}</div>
        {error && <p className="err">{error}</p>}
        {loading && !data && <p className="ot-text">{t('searching')}</p>}
        {data && (
          <>
            <div className="ot-card">
              <div className="inline" style={{ justifyContent: 'space-between' }}>
                <h2 className="ot-h3">{t('alarms')}</h2>
                {firing.length ? <span className="ot-chip ot-chip--bad">{t('firing', { n: firing.length })}</span> : <span className="ot-chip ot-chip--good">{t('allOk')}</span>}
              </div>
              <div className="ot-list">
                {alarms.map((a) => (
                  <div key={a.name} className="ot-row" style={{ cursor: 'default' }} data-app={accentOf(a.app)}>
                    <span className="ot-row__body">
                      <span className="ot-row__title">{a.name}</span>
                      <span className="ot-row__sub">{a.description || a.reason}</span>
                    </span>
                    <span className={`ot-chip ${a.state === 'ALARM' ? 'ot-chip--bad' : a.state === 'OK' ? 'ot-chip--good' : 'ot-chip--warn'}`}>{a.state}</span>
                  </div>
                ))}
                {!alarms.length && <p className="ot-caption">{t('noAlarms')}</p>}
              </div>
            </div>

            <div className="inline" style={{ justifyContent: 'space-between' }}>
              <h2 className="ot-h3">{t('logLines')}</h2>
              <span className="ot-caption">{loading ? t('updating') : capped && app ? t('ofLatest', { n: entries.length, max: MAX_LINES }) : t('inWindow', { n: `${entries.length}${capped ? '+' : ''}`, window: period })}</span>
            </div>
            <div className="ot-list">
              {entries.map((e, i) => (
                <button key={i} className="ot-row" style={{ alignItems: 'flex-start' }} onClick={() => setOpen(open === i ? null : i)} data-app={accentOf(e.app)}>
                  <span className="ot-chip" style={{ flex: 'none' }}>{nameOf(e.app)}</span>
                  <span className="ot-row__body">
                    <span className="ot-row__sub">{new Date(e.time).toLocaleString(LOCALE[lang])} · {e.fn}</span>
                    {open === i
                      ? <pre className="logline">{clean(e.message)}</pre>
                      : <span className="ot-row__title" style={{ fontWeight: 700 }}>{clean(e.message).split('\n')[0]}</span>}
                  </span>
                </button>
              ))}
              {!entries.length && <div className="ot-row ot-row--empty"><span className="ot-row__body">{t('noErrorsWindow')}</span></div>}
            </div>
          </>
        )}
      </div>
    </>
  )
}
