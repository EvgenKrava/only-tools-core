import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, auth, type SessionUser } from './auth'
import { Icon } from './icons'
import { Users } from './Users'
import { Overview } from './Overview'
import { AppPage } from './AppPage'
import { Errors } from './Errors'
import { Billing } from './Billing'
import { More } from './More'
import { Posts } from './Posts'
import { LangSwitch, useT } from './i18n'
import { Link, href, navigate, useRoute } from './router'
import { useSnapshot } from './snapshot'
import { APPS } from './types'

type Tab = 'overview' | 'users' | 'errors' | 'more'
const TAB_PATH: Record<Tab, string> = { overview: '/', users: '/users', errors: '/errors', more: '/more' }
/** Which tab is lit for each address; pages opened from a tab keep that tab lit. */
const TAB_OF: Record<string, Tab> = { '': 'overview', apps: 'overview', users: 'users', errors: 'errors', more: 'more', billing: 'more', posts: 'more' }

export function App() {
  const [me, setMe] = useState<SessionUser | null | undefined>(undefined)
  const { t } = useT()

  useEffect(() => {
    auth.then(async (a) => {
      const u = await a.currentUser()
      if (!u) return a.signIn(location.pathname + location.search)
      setMe(u)
    }).catch(() => setMe(null))
  }, [])

  if (me === undefined) return <div className="center"><p className="ot-text">{t('loading')}</p></div>
  if (!me || !me.groups.includes('platform-admin'))
    return (
      <div className="center"><div className="stack" style={{ alignItems: 'center' }}>
        <h1 className="ot-h2">{t('noAccess')}</h1>
        <p className="ot-text">{t('noAccessText')}</p>
        <LangSwitch />
        <a className="ot-btn" href="/">{t('backHome')}</a>
      </div></div>
    )
  return <Shell me={me} />
}

function Shell({ me }: { me: SessionUser }) {
  const { t } = useT()
  const route = useRoute()
  const stats = useSnapshot()
  const tab = TAB_OF[route.section]
  const [waiting, setWaiting] = useState(0)
  const main = useRef<HTMLElement>(null)
  const scrolls = useRef(new Map<string, number>())

  // The number on the Users tab. It is only a hint, so a failure stays silent here; the Users page shows it.
  useEffect(() => {
    Promise.all([api<{ requests: { status: string }[] }>('/access'), api<{ leads: unknown[] }>('/leads')])
      .then(([a, l]) => setWaiting(a.requests.filter((r) => r.status === 'new').length + l.leads.length)).catch(() => {})
  }, [])
  // Admins' own visits are not counted (hit.js reads this cookie on every site).
  useEffect(() => {
    if (location.hostname.endsWith('onlytools.click')) document.cookie = 'ot_nocount=1; path=/; max-age=31536000; samesite=lax; domain=onlytools.click'
  }, [])
  useEffect(() => { if (!tab) navigate('/', { replace: true }) }, [tab])
  useEffect(() => { document.title = `${tab ? t(tab) : 'Admin'} · Only Tools` }, [tab, t])
  // A new page starts at the top; "back" returns to where the list was left.
  useLayoutEffect(() => { main.current?.scrollTo(0, scrolls.current.get(route.key) ?? 0) }, [route.key])

  const item = (id: Tab, icon: string, badge = 0) => {
    const path = TAB_PATH[id]
    return (
      <Link to={path} className={`ot-nav__item${tab === id ? ' is-active' : ''}`} aria-current={tab === id ? 'page' : undefined}
        onClick={(e) => {
          // Tapping the open tab again scrolls its page up instead of adding the same page to the history.
          if (location.pathname.replace(/\/$/, '') === href(path) && !location.search) { e.preventDefault(); main.current?.scrollTo({ top: 0, behavior: 'smooth' }) }
        }}>
        <span className="ot-nav__pill"><Icon name={icon} />{badge > 0 && <b className="nav-badge" aria-hidden="true">{badge}</b>}</span>
        <span>{t(id)}</span>{badge > 0 && <span className="sr-only">{t('requests')}: {badge}</span>}
      </Link>
    )
  }

  return (
    <div className="ot-shell">
      <div className="ot-layout">
        <nav className="ot-nav" aria-label="Admin">
          <Link to="/" className="ot-brand ot-nav__brand"><b className="ot-logo" aria-hidden="true"><i /><i /><i /><i /></b><span>Admin</span></Link>
          {item('overview', 'chart')}
          {item('users', 'users', waiting)}
          {item('errors', 'alert')}
          {item('more', 'more')}
          <div className="ot-nav__apps nav-apps">
            <span className="ot-nav__label">{t('apps')}</span>
            {APPS.map((a) => {
              const on = route.section === 'apps' && route.id === a.id
              return (
                <Link key={a.id} to={`/apps/${a.id}`} className={`ot-nav__app${on ? ' is-current' : ''}`} data-app={a.accent} aria-current={on ? 'page' : undefined}>
                  <span className="ot-appicon"><Icon name={a.id} /></span>{a.name}
                </Link>
              )
            })}
          </div>
        </nav>
        <main className="ot-main" ref={main} onScroll={(e) => scrolls.current.set(route.key, e.currentTarget.scrollTop)}>
          {route.section === '' && <Overview stats={stats} />}
          {route.section === 'apps' && <AppPage id={route.id} stats={stats} />}
          {route.section === 'users' && <Users me={me} id={route.id} onWaiting={setWaiting} />}
          {route.section === 'errors' && <Errors app={route.query.get('app')} />}
          {route.section === 'more' && <More me={me} />}
          {route.section === 'billing' && <Billing />}
          {route.section === 'posts' && <Posts id={route.id} />}
        </main>
      </div>
    </div>
  )
}
