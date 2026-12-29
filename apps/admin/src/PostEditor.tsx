import { useEffect, useRef, useState } from 'react'
import { api } from './auth'
import { LANGS, useT, type Lang } from './i18n'
import { Icon } from './icons'
import { BackHeader } from './parts'
import { goBack, navigate } from './router'
import type { Status } from './Posts'

interface Text { title: string; description: string; body: string }
interface Form { slug: string; date: string; status: Status; app: string; texts: Record<Lang, Text> }
type Saved = Omit<Form, 'texts'> & { texts: Partial<Record<Lang, Text>>; updatedAt: string }

const EMPTY: Text = { title: '', description: '', body: '' }
/** en-CA writes the local day as YYYY-MM-DD. */
const today = () => new Date().toLocaleDateString('en-CA')
const blank = (): Form => ({ slug: '', date: today(), status: 'draft', app: 'hub', texts: { en: EMPTY, uk: EMPTY, ru: EMPTY } })
const toForm = ({ slug, date, status, app, texts }: Saved): Form =>
  ({ slug, date, status, app, texts: { en: texts.en ?? EMPTY, uk: texts.uk ?? EMPTY, ru: texts.ru ?? EMPTY } })
const isFilled = (x: Text) => !!(x.title.trim() || x.description.trim() || x.body.trim())
const PREFIX: Record<Lang, string> = { en: '', uk: '/uk', ru: '/ru' }

const LETTERS: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', ё: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'iu', я: 'ia',
}
/** "Что нового: декабрь" → "chto-novogo-dekabr" */
export const slugFrom = (title: string) =>
  title.toLowerCase().replace(/[а-яёєіїґ]/g, (c) => LETTERS[c] ?? '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '')
const autoSlug = (f: Form) => slugFrom(f.texts.en.title || f.texts.uk.title || f.texts.ru.title)

// Unsaved text stays in this browser, so a closed tab or a phone call does not lose it.
const keyOf = (slug: string | null) => `ot-post:${slug ?? 'new'}`
const readUnsaved = (slug: string | null): Form | null => {
  try { return JSON.parse(localStorage.getItem(keyOf(slug)) ?? 'null') as Form | null } catch { return null }
}

/** A new post moves to its own address after the first save; this carries the "saved" message over. */
let justSaved: Status | null = null

export function PostEditor({ slug }: { slug: string | null }) {
  const { t, lang: uiLang } = useT()
  const [saved, setSaved] = useState<Form | null>(slug ? null : blank)
  const [form, setForm] = useState<Form | null>(null)
  const [ownSlug, setOwnSlug] = useState(false)
  const [restored, setRestored] = useState(false)
  const [lang, setLang] = useState<Lang>(uiLang)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState<Status | null>(() => justSaved)
  const [preview, setPreview] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { justSaved = null }, [])
  useEffect(() => {
    const open = (server: Form) => {
      const local = readUnsaved(slug)
      const differs = !!local && JSON.stringify(local) !== JSON.stringify(server)
      setSaved(server); setForm(differs ? local : server); setRestored(differs)
      if (differs && !slug) setOwnSlug(local.slug !== autoSlug(local))
      const shown = differs ? local : server
      if (!isFilled(shown.texts[uiLang])) setLang(LANGS.find((l) => isFilled(shown.texts[l.code]))?.code ?? uiLang)
    }
    if (!slug) return open(blank())
    api<Saved>(`/posts/${slug}`).then((p) => open(toForm(p))).catch((e) => setError((e as Error).message))
    // Only when another post is opened: switching the admin's language must not reload the text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  const dirty = !!form && JSON.stringify(form) !== JSON.stringify(saved)
  useEffect(() => {
    if (!form) return
    try { if (dirty) localStorage.setItem(keyOf(slug), JSON.stringify(form)); else localStorage.removeItem(keyOf(slug)) } catch { /* private mode */ }
  }, [form, dirty, slug])

  const title = t(slug ? 'post' : 'postNew')
  if (!form) return <><BackHeader parent="/posts" title={title} /><div className="ot-content more">{error ? <p className="err">{error}</p> : <p className="ot-text">{t('loading')}</p>}</div></>

  const change = (next: Form) => { setNote(null); setForm(slug || ownSlug ? next : { ...next, slug: autoSlug(next) }) }
  const text = form.texts[lang]
  const setText = (part: Partial<Text>) => change({ ...form, texts: { ...form.texts, [lang]: { ...text, ...part } } })

  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError('')
    try { await work() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const save = (status: Status) => run(async () => {
    const out = toForm(await api<Saved>(`/posts/${form.slug}`, { method: slug ? 'PUT' : 'POST', body: JSON.stringify({ ...form, status }) }))
    setSaved(out); setForm(out); setRestored(false); setNote(status)
    if (!slug) { justSaved = status; localStorage.removeItem(keyOf(null)); navigate(`/posts/${out.slug}`, { replace: true }) }
  })
  const show = () => run(async () => {
    const out = await api<{ html: string }>('/posts/preview', { method: 'POST', body: JSON.stringify({ ...form, slug: form.slug || 'preview', lang }) })
    setPreview(out.html)
  })
  const remove = () => {
    if (!confirm(t('postDeleteConfirm', { title: text.title || form.slug }))) return
    void run(async () => {
      await api('/posts/delete', { method: 'POST', body: JSON.stringify({ slug }) })
      localStorage.removeItem(keyOf(slug)); goBack('/posts')
    })
  }

  /** Puts markdown around the selection, or in front of each selected line. */
  const mark = (before: string, after = '', eachLine = false) => {
    const el = area.current
    if (!el) return
    const { selectionStart: a, selectionEnd: b, value } = el
    const from = eachLine ? value.lastIndexOf('\n', a - 1) + 1 : a
    const picked = value.slice(from, b)
    const put = eachLine ? picked.split('\n').map((l) => before + l).join('\n') : before + picked + after
    setText({ body: value.slice(0, from) + put + value.slice(b) })
    const at = eachLine ? from + put.length : from + before.length + picked.length
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(eachLine ? at : from + before.length, at) })
  }
  const tool = (label: string, sign: string, act: () => void) => <button type="button" className="ot-btn ot-btn--sm ot-btn--outline" aria-label={label} title={label} onClick={act}>{sign}</button>
  const live = saved?.status === 'published'
  const publicUrl = `${PREFIX[lang]}/blog/${form.slug}`

  return (
    <>
      <BackHeader parent="/posts" title={title}><span className={`ot-chip ot-chip--${live ? 'good' : 'warn'}`}>{t(live ? 'published' : 'draft')}</span></BackHeader>
      <div className="ot-content post-editor">
        {restored && (
          <div className="ot-card inline" role="status"><span className="ot-text post-editor__grow">{t('postRestored')}</span>
            <button className="ot-btn ot-btn--sm ot-btn--outline" onClick={() => { setForm(saved); setRestored(false); setOwnSlug(false) }}>{t('postDiscard')}</button></div>
        )}
        <div className="ot-segment lang-switch" role="group" aria-label={t('postLang')}>
          {LANGS.map((l) => <button key={l.code} lang={l.code} title={l.name} aria-pressed={lang === l.code} onClick={() => setLang(l.code)}>{l.label}{isFilled(form.texts[l.code]) ? ' ✓' : ''}</button>)}
        </div>
        <p className="tg-note post-editor__note">{t('postLangHint')}</p>
        <label className="ot-field"><span className="ot-label">{t('postTitle')}</span>
          <input className="ot-input" lang={lang} value={text.title} maxLength={160} onChange={(e) => setText({ title: e.target.value })} /></label>
        <div className="ot-field"><label className="ot-label" htmlFor="post-body">{t('postBody')}</label>
          <div className="inline" role="group" aria-label={t('postFormat')}>
            {tool(t('fmtHeading'), 'H', () => mark('## ', '', true))}
            {tool(t('fmtBold'), 'B', () => mark('**', '**'))}
            {tool(t('fmtList'), '•', () => mark('- ', '', true))}
            {tool(t('fmtLink'), '🔗', () => mark('[', '](https://)'))}
          </div>
          <textarea id="post-body" ref={area} className="ot-textarea" lang={lang} rows={16} value={text.body} maxLength={40000} onChange={(e) => setText({ body: e.target.value })} />
          <span className="ot-hint">{t('postBodyHint')}</span></div>
        <label className="ot-field"><span className="ot-label">{t('postDescription')}</span>
          <textarea className="ot-textarea" lang={lang} rows={2} value={text.description} maxLength={300} onChange={(e) => setText({ description: e.target.value })} />
          <span className="ot-hint">{t('postDescriptionHint')}</span></label>
        <div className="post-editor__pair">
          <label className="ot-field"><span className="ot-label">{t('postDate')}</span>
            <input className="ot-input" type="date" value={form.date} onChange={(e) => change({ ...form, date: e.target.value })} /></label>
          <label className="ot-field"><span className="ot-label">{t('postAbout')}</span>
            <select className="ot-select" value={form.app} onChange={(e) => change({ ...form, app: e.target.value })}>
              <option value="hub">Only Tools</option><option value="car">CarLog</option><option value="money">MoneyLog</option><option value="food">FoodLog</option><option value="gig">{t('aboutBusiness')}</option>
            </select></label>
        </div>
        <label className="ot-field"><span className="ot-label">{t('postAddress')}</span>
          <input className="ot-input" value={form.slug} maxLength={80} disabled={!!slug} autoCapitalize="none" spellCheck={false}
            onChange={(e) => { setOwnSlug(true); setNote(null); setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[\s_]+/g, '-') }) }} />
          <span className="ot-hint">{slug ? t('postAddressLocked') : `onlytools.click/blog/${form.slug || '…'}`}</span></label>

        {error && <p className="err" role="alert">{error}</p>}
        {note && !dirty && <p className="ot-text" role="status">{t(note === 'published' ? 'postIsLive' : 'postIsDraft')} {note === 'published' && <a href={publicUrl} target="_blank" rel="noopener">{t('postOpen')}</a>}</p>}
        <div className="inline">
          <button className="ot-btn" disabled={busy || !form.slug || (live && !dirty)} onClick={() => save('published')}>{t(live ? 'postUpdate' : 'postPublish')}</button>
          {!live && <button className="ot-btn ot-btn--outline" disabled={busy || !form.slug || !dirty} onClick={() => save('draft')}>{t('postSaveDraft')}</button>}
          <button className="ot-btn ot-btn--outline" disabled={busy || !isFilled(text)} onClick={show}>{t('postPreview')}</button>
        </div>
        {slug && (
          <div className="inline">
            {live && <button className="ot-btn ot-btn--sm ot-btn--ghost" disabled={busy} onClick={() => save('draft')}>{t('postUnpublish')}</button>}
            <button className="ot-btn ot-btn--sm ot-btn--ghost err" disabled={busy} onClick={remove}>{t('postDelete')}</button>
          </div>
        )}
      </div>
      {preview && <Preview html={preview} onClose={() => setPreview('')} />}
    </>
  )
}

/** The real page, made by the same code as the public blog. Scripts are off inside (sandbox). */
function Preview({ html, onClose }: { html: string; onClose: () => void }) {
  const { t } = useT()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="post-preview" aria-label={t('postPreview')} onClose={onClose}>
      <div className="post-preview__bar"><b>{t('postPreview')}</b><button className="ot-btn ot-btn--sm" onClick={() => ref.current?.close()}>{t('postClose')}</button></div>
      <iframe title={t('postPreview')} sandbox="" srcDoc={html} />
    </dialog>
  )
}
