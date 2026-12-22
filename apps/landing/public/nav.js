// The bar at the top of every page (markup: scripts/site-nav.mjs): language, sign-in state and the Apps menu.
import { currentUser, signIn } from '/auth.js'

const head = document.querySelector('.site-head')
const menu = head.querySelector('.menu')

function translate() {
  const lang = document.documentElement.lang
  const pre = { uk: '/uk', ru: '/ru' }[lang] ?? ''
  head.querySelectorAll('[data-en]').forEach((el) => { el.textContent = el.dataset[lang] ?? el.dataset.en })
  head.querySelectorAll('[data-path]').forEach((a) => { a.href = pre + a.dataset.path })
}
translate()
// The home page and /plus/ switch language in place.
new MutationObserver(translate).observe(document.documentElement, { attributeFilter: ['lang'] })

// The menu closes after a choice, on Esc and on a tap anywhere else.
menu.addEventListener('click', (e) => { if (e.target.closest('a')) menu.open = false })
document.addEventListener('click', (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false })
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !menu.open) return
  menu.open = false
  menu.querySelector('summary').focus()
})

const sign = document.getElementById('nav-sign')
const user = await currentUser().catch(() => null)
if (user) {
  sign.className = 'ot-avatar'
  sign.title = sign.ariaLabel = user.email
  sign.textContent = (user.name || user.email)[0].toUpperCase()
  if (user.groups.includes('platform-admin')) head.querySelectorAll('[data-admin]').forEach((el) => { el.hidden = false })
} else {
  sign.addEventListener('click', (e) => { e.preventDefault(); signIn(location.pathname) })
}
