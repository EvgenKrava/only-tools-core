import { useEffect, useState } from 'react'
import { api } from './auth'
import { APPS } from './types'
import { LOCALE, useT, type Lang } from './i18n'

interface AccessRequest { app: string; email: string; note: string; lang: Lang; status: 'new' | 'approved'; createdAt: string }
interface Data { requests: AccessRequest[]; totals: Record<string, number> }

const appOf = (id: string) => APPS.find((a) => a.id === id)
const keyOf = (r: AccessRequest) => `${r.app}#${r.email}`

/** The letter for someone who already has an account: Cognito emails only new ones. In the language they asked in. */
const LETTER: Record<Lang, (app: string) => [subject: string, body: string]> = {
  en: (a) => [`Your access to ${a}`, `Hi! Your access to ${a} is open. Sign in with this email: https://onlytools.click/#apps`],
  uk: (a) => [`Доступ до ${a}`, `Вітаю! Доступ до ${a} відкрито. Увійдіть із цим email: https://onlytools.click/#apps`],
  ru: (a) => [`Доступ к ${a}`, `Здравствуйте! Доступ к ${a} открыт. Войдите с этим email: https://onlytools.click/#apps`],
}
const mailto = (r: AccessRequest) => {
  const [subject, body] = LETTER[r.lang](appOf(r.app)?.name ?? r.app)
  return `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/** Requests from the public form, on top of the user list. onApproved lets the list show the new role,
 *  onWaiting keeps the number on the Users tab right. */
export function AccessRequests({ onApproved, onWaiting }: { onApproved: () => void; onWaiting: (n: number) => void }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  // What to say after an approval; kept until the page is left.
  const [approved, setApproved] = useState<{ request: AccessRequest; invited: boolean }[]>([])
  const { t, lang } = useT()

  useEffect(() => { api<Data>('/access').then(setData).catch((e) => setError((e as Error).message)) }, [])

  const settle = async (r: AccessRequest, action: 'approve' | 'decline') => {
    setBusy(keyOf(r)); setError('')
    try {
      const out = await api<{ invited?: boolean }>(`/access/${action}`, { method: 'POST', body: JSON.stringify({ app: r.app, email: r.email }) })
      setData((d) => d && { ...d, requests: d.requests.filter((x) => keyOf(x) !== keyOf(r)) })
      if (action === 'approve') { setApproved((l) => [{ request: r, invited: !!out.invited }, ...l]); onApproved() }
    } catch (e) { setError((e as Error).message) } finally { setBusy('') }
  }

  const waiting = data?.requests.filter((r) => r.status === 'new') ?? []
  useEffect(() => { if (data) onWaiting(waiting.length) }, [data, waiting.length, onWaiting])
  const totals = Object.entries(data?.totals ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])

  return (
    <section className="ot-card">
      <div className="inline" style={{ justifyContent: 'space-between' }}>
        <h2 className="ot-h3">{t('requests')}</h2>
        {waiting.length > 0 && <span className="ot-chip">{waiting.length}</span>}
      </div>
      {totals.length > 0 && <p className="ot-caption">{t('requestsTotal', { list: totals.map(([id, n]) => `${appOf(id)?.name ?? id} ${n}`).join(' · ') })}</p>}
      {error && <p className="err">{error}</p>}
      {approved.map(({ request: r, invited }) => (
        <div key={keyOf(r)} className="request request--done" role="status">
          <span>{t(invited ? 'approvedInvited' : 'approvedExisting', { email: r.email, app: appOf(r.app)?.name ?? r.app })}</span>
          {!invited && <a className="ot-btn ot-btn--sm" href={mailto(r)}>{t('writeThem')}</a>}
        </div>
      ))}
      {data && !waiting.length && <p className="ot-text">{t('noRequests')}</p>}
      {waiting.map((r) => (
        <div key={keyOf(r)} className="request">
          <div className="inline">
            <span className="ot-chip" data-app={appOf(r.app)?.accent}>{appOf(r.app)?.name ?? r.app}</span>
            <span className="ot-caption">{new Date(r.createdAt).toLocaleDateString(LOCALE[lang])} · {r.lang.toUpperCase()}</span>
          </div>
          <b className="request__email">{r.email}</b>
          {r.note && <p className="ot-text request__note">{r.note}</p>}
          <div className="inline">
            <button className="ot-btn ot-btn--sm" disabled={!!busy} onClick={() => settle(r, 'approve')}>{busy === keyOf(r) ? t('sending') : t('approve')}</button>
            <button className="ot-btn ot-btn--sm ot-btn--outline" disabled={!!busy} onClick={() => confirm(t('declineConfirm', { email: r.email })) && settle(r, 'decline')}>{t('decline')}</button>
          </div>
        </div>
      ))}
    </section>
  )
}
