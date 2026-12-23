import { useCallback, useEffect, useState } from 'react'
import { api, type SessionUser } from './auth'
import { Icon } from './icons'
import { APPS, type User } from './types'
import { LOCALE, useT } from './i18n'
import { AccessRequests } from './AccessRequests'
import { Leads } from './Leads'
import { BackHeader } from './parts'
import { Link, navigate } from './router'

const appOf = (g: string) => APPS.find((a) => g.startsWith(`${a.id}-`))

function RoleChips({ groups }: { groups: string[] }) {
  return (
    <span className="chips">
      {groups.includes('platform-admin') && <span className="ot-chip" data-app="hub">admin</span>}
      {groups.filter((g) => g.endsWith('-user')).map((g) => {
        const a = appOf(g)
        return <span key={g} className="ot-chip" data-app={a?.accent}>{a?.name ?? g}</span>
      })}
    </span>
  )
}

/** id: a username, 'invite', or null for the list. The list stays loaded while a person is open. */
export function Users({ me, id, onWaiting }: { me: SessionUser; id: string | null; onWaiting: (n: number) => void }) {
  const [users, setUsers] = useState<User[] | null>(null)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  // The open person when they are not in the loaded list: opened by address, or outside the current search.
  const [single, setSingle] = useState<User | null>(null)
  const { t } = useT()
  // The number on the Users tab: enquiries plus access requests. It changes once both lists are loaded.
  const [leads, setLeads] = useState<number | null>(null)
  const [requests, setRequests] = useState<number | null>(null)
  useEffect(() => { if (leads !== null && requests !== null) onWaiting(leads + requests) }, [leads, requests, onWaiting])

  const load = useCallback(async (q = '') => {
    setError('')
    try { setUsers((await api<{ users: User[] }>(`/users${q ? `?search=${encodeURIComponent(q)}` : ''}`)).users) }
    catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { const t = setTimeout(() => load(search.trim()), search ? 300 : 0); return () => clearTimeout(t) }, [search, load])

  const open = id && id !== 'invite' ? users?.find((x) => x.username === id) ?? (single?.username === id ? single : null) : null
  const missing = id && id !== 'invite' && !open ? id : null
  useEffect(() => {
    if (!missing) return
    setError('')
    api<User>(`/users/${encodeURIComponent(missing)}`).then(setSingle).catch((e) => setError((e as Error).message))
  }, [missing])

  const replace = (u: User) => { setUsers((list) => list?.map((x) => (x.username === u.username ? u : x)) ?? null); setSingle(u) }

  if (open) return <UserDetail key={open.username} user={open} me={me} onChange={replace} />
  if (missing) return <><BackHeader parent="/users" title={t('users')} /><div className="ot-content">{error ? <p className="err">{error}</p> : <p className="ot-text">{t('loading')}</p>}</div></>
  if (id === 'invite') return <Invite onDone={(u) => { setUsers((l) => l && [u, ...l]); setSingle(u); navigate(`/users/${encodeURIComponent(u.username)}`, { replace: true }) }} />

  return (
    <>
      <header className="ot-header">
        <h1 className="ot-h2">{t('users')}</h1>
        <Link className="ot-btn ot-btn--sm" to="/users/invite"><Icon name="plus" />{t('invite')}</Link>
      </header>
      <div className="ot-content">
        <Leads onCount={setLeads} />
        <AccessRequests onWaiting={setRequests} onApproved={() => load(search.trim())} />
        <label className="ot-search">
          <Icon name="search" />
          <input className="ot-input" placeholder={t('searchEmail')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        {error && <p className="err">{error}</p>}
        {users && <p className="ot-caption">{users.length === 1 ? t('userCountOne') : t('userCount', { n: users.length })}</p>}
        <div className="ot-list">
          {users?.map((u) => (
            <Link key={u.username} className="ot-row" to={`/users/${encodeURIComponent(u.username)}`}>
              <span className="ot-avatar">{(u.name || u.email || '?')[0]!.toUpperCase()}</span>
              <span className="ot-row__body">
                <span className="ot-row__title">{u.email}</span>
                <span className="ot-row__sub">{u.providers.join(' + ')}{u.enabled ? '' : ` · ${t('disabled')}`}</span>
                <RoleChips groups={u.groups} />
              </span>
            </Link>
          ))}
          {users?.length === 0 && <div className="ot-row ot-row--empty"><span className="ot-row__body">{t('noUsers')}</span></div>}
        </div>
      </div>
    </>
  )
}

function UserDetail({ user, me, onChange }: { user: User; me: SessionUser; onChange: (u: User) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isMe = user.email === me.email
  const { t, lang } = useT()
  const u = encodeURIComponent(user.username)

  const run = async (path: string, method: string) => {
    setBusy(true); setError('')
    try { onChange(await api<User>(path, { method })) } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const toggle = (group: string, on: boolean) => run(`/users/${u}/groups/${encodeURIComponent(group)}`, on ? 'PUT' : 'DELETE')
  const has = (g: string) => user.groups.includes(g)

  return (
    <>
      <BackHeader parent="/users" title={user.email} />
      <div className="ot-content">
        <div className="ot-card">
          <div className="inline">
            <span className={`ot-chip ${user.enabled ? 'ot-chip--good' : 'ot-chip--bad'}`}>{user.enabled ? t('active') : t('disabledChip')}</span>
            <span className="ot-chip ot-chip--neutral">{user.providers.join(' + ')}</span>
            {user.createdAt && <span className="ot-caption">{t('joined', { date: new Date(user.createdAt).toLocaleDateString(LOCALE[lang]) })}</span>}
          </div>
          {error && <p className="err">{error}</p>}
        </div>

        <div className="ot-card">
          <h2 className="ot-h3">{t('roles')}</h2>
          <div className="role-grid">
            <span className="head">{t('app')}</span><span className="head">{t('access')}</span><span className="head">{t('admin')}</span>
            {APPS.map((a) => (
              <div key={a.id} style={{ display: 'contents' }} data-app={a.accent}>
                <span className="inline"><span className="ot-appicon" data-app={a.accent} />{a.name}</span>
                <input type="checkbox" className="ot-switch" disabled={busy} checked={has(`${a.id}-user`)}
                  onChange={(e) => toggle(`${a.id}-user`, e.target.checked)} aria-label={t('accessOf', { app: a.name })} />
                <input type="checkbox" className="ot-switch" disabled={busy} checked={has(`${a.id}-admin`)}
                  onChange={(e) => toggle(`${a.id}-admin`, e.target.checked)} aria-label={t('adminOf', { app: a.name })} />
              </div>
            ))}
            <span className="inline"><b>{t('platformAdmin')}</b></span>
            <span />
            <input type="checkbox" className="ot-switch" disabled={busy || isMe} checked={has('platform-admin')}
              onChange={(e) => toggle('platform-admin', e.target.checked)} aria-label={t('platformAdmin')} />
          </div>
          <p className="ot-hint">{t('rolesHint')}</p>
        </div>

        <div className="ot-card">
          <h2 className="ot-h3">{t('account')}</h2>
          <div className="inline">
            <button className="ot-btn ot-btn--sm ot-btn--outline" disabled={busy} onClick={() => run(`/users/${u}/signout`, 'POST')}>{t('signOutAll')}</button>
            {!isMe && (user.enabled
              ? <button className="ot-btn ot-btn--sm ot-btn--danger" disabled={busy} onClick={() => confirm(t('disableConfirm', { email: user.email })) && run(`/users/${u}/disable`, 'POST')}>{t('disable')}</button>
              : <button className="ot-btn ot-btn--sm" disabled={busy} onClick={() => run(`/users/${u}/enable`, 'POST')}>{t('enable')}</button>)}
          </div>
        </div>
      </div>
    </>
  )
}

function Invite({ onDone }: { onDone: (u: User) => void }) {
  const [email, setEmail] = useState('')
  const [groups, setGroups] = useState<string[]>(['carlog-user', 'foodlog-user'])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { t } = useT()
  const flip = (g: string) => setGroups((l) => (l.includes(g) ? l.filter((x) => x !== g) : [...l, g]))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('')
    try { onDone(await api<User>('/users', { method: 'POST', body: JSON.stringify({ email, groups }) })) }
    catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  return (
    <>
      <BackHeader parent="/users" title={t('invite')} />
      <form className="ot-content" onSubmit={submit}>
        <div className="ot-card">
          <label className="ot-field">
            <span className="ot-label">{t('email')}</span>
            <input className="ot-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
            <span className="ot-hint">{t('inviteHint')}</span>
          </label>
          <span className="ot-label">{t('access')}</span>
          {APPS.map((a) => (
            <label key={a.id} className="inline" style={{ justifyContent: 'space-between' }}>
              <span>{a.name}</span>
              <input type="checkbox" className="ot-switch" checked={groups.includes(`${a.id}-user`)} onChange={() => flip(`${a.id}-user`)} />
            </label>
          ))}
          {error && <p className="err">{error}</p>}
          <button className="ot-btn ot-btn--block" disabled={busy}>{busy ? t('sending') : t('sendInvite')}</button>
        </div>
      </form>
    </>
  )
}
