import type { ReactNode } from 'react'
import { Icon } from './icons'
import { LOCALE, useT } from './i18n'
import { goBack } from './router'
import type { Snapshot } from './snapshot'

/** Header of a page opened from another one: the way back is always at the top left. */
export function BackHeader({ parent, title, children }: { parent: string; title: string; children?: ReactNode }) {
  const { t } = useT()
  return (
    <header className="ot-header">
      <div className="inline header-title">
        <button className="ot-btn ot-btn--icon ot-btn--ghost" onClick={() => goBack(parent)} aria-label={t('back')}><Icon name="back" /></button>
        <h1 className="ot-h2">{title}</h1>
      </div>
      {children}
    </header>
  )
}

export function Bars({ values, highlightLast = false, label }: { values: number[]; highlightLast?: boolean; label: string }) {
  const max = Math.max(...values, 0)
  return (
    <div className="ot-bars" style={{ height: 72, gap: 3 }} role="img" aria-label={label}>
      {values.map((v, i) => (
        <i key={i} className={highlightLast && i === values.length - 1 ? 'is-today' : undefined}
          style={{ ['--h' as string]: `${max ? Math.max(4, (v / max) * 100) : 4}%` }} title={String(v)} />
      ))}
    </div>
  )
}

export function Stat({ value, unit }: { value: string; unit: string }) {
  return <div className="ot-stat"><span className="ot-stat__value" style={{ fontSize: 26 }}>{value}</span><span className="ot-stat__unit">{unit}</span></div>
}

const percent = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`

/** Came / started / came back for one app. */
export function PeopleNumbers({ p }: { p: NonNullable<Snapshot['people']>['byApp'][string] }) {
  const { t, lang } = useT()
  const num = (n: number) => n.toLocaleString(LOCALE[lang])
  const cell = (value: string, label: string, share?: string) => (
    <span><b>{value}{share && <em>{share}</em>}</b><small>{label}</small></span>
  )
  return (
    <span className="tg-row__nums">
      {cell(num(p.came), t('came'))}
      {cell(num(p.started), t('started'), p.came ? percent(p.started, p.came) : undefined)}
      {cell(p.couldReturn ? t('ofN', { v: num(p.returned), n: num(p.couldReturn) }) : '—', t('returned'))}
    </span>
  )
}

export function PeopleNote({ people }: { people: NonNullable<Snapshot['people']> }) {
  const { t, lang } = useT()
  return (
    <p className="tg-note">
      {people.since
        ? t('peopleSince', { date: new Date(`${people.since}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\.$/, '') })
        : t('peopleNone')} {t('peopleHint')}
    </p>
  )
}
