import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'

// Every section has its own address under /admin, so "back", reload and shared links work.
// CloudFront already serves the admin for any /admin/... path (infra/main/web.tf).
const BASE = '/admin'
/** depth: how many admin screens are behind this one; key: tells history entries apart (scroll positions). */
interface Entry { depth: number; key: string }
const entry = (): Entry => (history.state as Entry | null)?.key ? (history.state as Entry) : { depth: 0, key: 'first' }
const newKey = () => Math.random().toString(36).slice(2)

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
window.addEventListener('popstate', emit)

export const href = (path: string) => (path === '/' ? BASE : BASE + path)

export function navigate(path: string, { replace = false } = {}) {
  const { depth } = entry()
  if (replace) history.replaceState({ depth, key: newKey() }, '', href(path))
  else history.pushState({ depth: depth + 1, key: newKey() }, '', href(path))
  emit()
}

/** The previous admin screen; `parent` when the page was opened directly by its address. */
export function goBack(parent: string) {
  if (entry().depth > 0) history.back()
  else navigate(parent, { replace: true })
}

// Links from before the sections had addresses: the access request email points at /admin?tab=users.
if (new URLSearchParams(location.search).get('tab') === 'users') navigate('/users', { replace: true })

export interface Route { section: string; id: string | null; query: URLSearchParams; key: string }

export function useRoute(): Route {
  const url = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => `${location.pathname}${location.search}`)
  const [path = '', search = ''] = url.split('?')
  const [section = '', id] = path.slice(BASE.length).split('/').filter(Boolean)
  return { section, id: id === undefined ? null : decodeURIComponent(id), query: new URLSearchParams(search), key: entry().key }
}

/** A real link (long press, open in a new tab) that does not reload the admin. */
export function Link({ to, onClick, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(to)
  }
  return <a {...rest} href={href(to)} onClick={click} />
}
