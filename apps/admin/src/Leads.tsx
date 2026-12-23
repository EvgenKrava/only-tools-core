import { useEffect, useState } from 'react'
import { api } from './auth'
import { LOCALE, useT, type Lang } from './i18n'

interface Lead { id: string; createdAt: string; task: string; business: string; contact: string; lang: Lang }

/** A link that opens the right app for the contact, or null when it is just text. */
export function contactHref(contact: string): string | null {
  const c = contact.trim()
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return `mailto:${encodeURIComponent(c).replace('%40', '@')}`
  const tg = c.match(/^(?:https?:\/\/)?(?:t\.me\/|@)(\w{4,32})$/)
  if (tg) return `https://t.me/${tg[1]}`
  if (/^\+?[\d\s()-]{7,20}$/.test(c)) return `tel:${c.replace(/[^\d+]/g, '')}`
  return null
}

/** Enquiries from the business pages, on top of the Users tab. */
export function Leads({ onCount }: { onCount: (n: number) => void }) {
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const { t, lang } = useT()

  useEffect(() => { api<{ leads: Lead[] }>('/leads').then((d) => setLeads(d.leads)).catch((e) => setError((e as Error).message)) }, [])
  useEffect(() => { if (leads) onCount(leads.length) }, [leads, onCount])

  const remove = async (l: Lead) => {
    if (!confirm(t('leadDeleteConfirm', { contact: l.contact }))) return
    setBusy(l.id); setError('')
    try {
      await api('/leads/delete', { method: 'POST', body: JSON.stringify({ id: l.id }) })
      setLeads((list) => list?.filter((x) => x.id !== l.id) ?? null)
    } catch (e) { setError((e as Error).message) } finally { setBusy('') }
  }

  return (
    <section className="ot-card">
      <div className="inline" style={{ justifyContent: 'space-between' }}>
        <h2 className="ot-h3">{t('leads')}</h2>
        {!!leads?.length && <span className="ot-chip">{leads.length}</span>}
      </div>
      {error && <p className="err">{error}</p>}
      {leads?.length === 0 && <p className="ot-text">{t('noLeads')}</p>}
      {leads?.map((l) => {
        const href = contactHref(l.contact)
        return (
          <div key={l.id} className="request">
            <span className="ot-caption">{new Date(l.createdAt).toLocaleString(LOCALE[lang], { dateStyle: 'medium', timeStyle: 'short' })} · {l.lang.toUpperCase()}</span>
            <b className="request__email">{href ? <a href={href}>{l.contact}</a> : l.contact}</b>
            {l.business && <p className="ot-text request__note">{l.business}</p>}
            <p className="ot-text request__note">{l.task}</p>
            <div className="inline"><button className="ot-btn ot-btn--sm ot-btn--outline" disabled={!!busy} onClick={() => remove(l)}>{t('leadDelete')}</button></div>
          </div>
        )
      })}
    </section>
  )
}
