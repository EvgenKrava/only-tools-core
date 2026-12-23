import { currentUser, signIn, signOut } from '/auth.js'
import { T } from '/copy.js'
import { LANGS, getLang, setLang, shotSrc } from '/i18n.js'

// Only Tools Plus and donations are paused (owner, 2026-11-27). Keep in step with scripts/site-nav.mjs.
const PAYMENTS = false
if (PAYMENTS) document.querySelector('.plus-teaser')?.removeAttribute('hidden')

const $ = (id) => document.getElementById(id)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const icon = (id) => `<svg class="ot-icon"><use href="#i-${id}"/></svg>`

let lang = getLang()
let apps = []
let user = null
// Short words such as "в" or "и" stay on the line of the word that follows them.
const t = (k) => (T[lang][k] ?? T.en[k]).replace(/(?<=^|[\s(])([а-яіїє]{1,2}) /gi, '$1\u00a0')
const has = (a) => user?.groups.includes(`${a.id}-user`)

/** Texts, page links and screenshots: needs nothing from the network. */
function translate() {
  const pre = { en: '', uk: '/uk', ru: '/ru' }[lang]
  document.documentElement.lang = lang
  document.title = t('meta.title')
  document.querySelector('meta[name="description"]').content = t('meta.desc')
  document.querySelectorAll('.home [data-t]').forEach((el) => { el.textContent = t(el.dataset.t) })
  document.querySelectorAll('.home [data-path]').forEach((a) => { a.href = pre + a.dataset.path })
  document.querySelectorAll('[data-shot]').forEach((img) => {
    const src = shotSrc(img.dataset.shot, lang)
    if (img.getAttribute('src') !== src) img.src = src
  })
  $('biz-cta').href = `mailto:oldfromkb@gmail.com?subject=${encodeURIComponent(t('biz.subject'))}`
}

function render() {
  translate()
  const pre = { en: '', uk: '/uk', ru: '/ru' }[lang]

  // The main button starts the app, or asks for access to an invite-only one. Whoever has the app just opens it.
  document.querySelectorAll('[data-cta]').forEach((a) => {
    const app = apps.find((x) => x.id === a.dataset.cta)
    a.href = app.invite && !has(app) ? app.invite : app.url
    if (has(app)) a.textContent = t('open').replace('{app}', app.name)
  })

  $('more').innerHTML = apps.filter((a) => !['carlog', 'moneylog'].includes(a.id)).map((a) => `
    <a class="row" href="${has(a) ? esc(a.url) : `${pre}/${a.id}`}">
      <span class="row__icon" data-app="${esc(a.accent)}">${icon(a.id)}</span>
      <span class="row__text"><span><b>${esc(a.name)}</b>${a.status === 'invite' && !has(a) ? ` <small>${t('row.invite')}</small>` : ''}</span><span>${t(`${a.id}.text`)}</span></span>
      <span class="row__end">${has(a) ? t('row.open') : ''}${icon('chev')}</span>
    </a>`).join('')

  const link = (href, label) => `<a href="${href}">${esc(label)}</a>`
  const column = (key, links) => `<nav aria-label="${esc(t(key))}"><b>${esc(t(key))}</b>${links.join('')}</nav>`
  $('foot').innerHTML = `
    ${column('foot.apps', apps.map((a) => link(`${pre}/${a.id}`, a.name)))}
    ${column('foot.blog', [link(`${pre}/blog`, t('foot.all')), link(`${pre}/blog/car-service-history`, t('foot.b1')), link(`${pre}/blog/calorie-counting-ukrainian-products`, t('foot.b2'))])}
    ${column('foot.business', [link(`${pre}/pilot`, t('foot.pilot')), link(`${pre}/chatgpt-plugins`, t('foot.plugins'))])}
    ${column('foot.legal', ['terms', 'privacy', 'refunds', 'contacts'].map((p) => link(`${pre}/${p}`, t(`foot.${p}`))))}
    <p class="ot-caption">© ${new Date().getFullYear()} Only Tools · onlytools.click</p>`

  $('account').innerHTML = `
    <div class="account">
      <div class="account__top">
        <div>
          <h2 class="title title--sm">${t(user ? 'acc.title' : 'acc.guest')}</h2>
          <p>${user ? t('acc.signedIn').replace('{email}', esc(user.email)) : t('acc.guestText')}</p>
        </div>
        <div class="account__actions">${user ? `
          ${PAYMENTS ? `<a class="ot-btn" href="/plus/">${t('plus')}</a>` : ''}
          ${user.groups.includes('platform-admin') ? `<a class="ot-btn" href="/admin">${t('admin')}</a>` : ''}
          <button class="ot-btn ot-btn--outline" id="sign-out">${t('signOut')}</button>` : `
          <button class="ot-btn big" id="sign-in">${t('acc.create')}</button>`}
        </div>
      </div>
      <div class="account__lang">
        <div><b id="lang-label">${t('acc.lang')}</b><span class="ot-caption">${t('acc.langHint')}</span></div>
        <div class="ot-segment" id="lang" role="group" aria-labelledby="lang-label">${LANGS.map((l) =>
    `<button lang="${l.code}" aria-pressed="${l.code === lang}" data-lang="${l.code}">${l.name}</button>`).join('')}</div>
      </div>
    </div>`
  if (user) $('sign-out').onclick = () => signOut()
  else $('sign-in').onclick = () => signIn('/')
}

$('account').addEventListener('click', (e) => {
  const code = e.target.closest('[data-lang]')?.dataset.lang
  if (!code || code === lang) return
  lang = code
  setLang(code)
  render()
  $('lang').querySelector('[aria-pressed="true"]').focus()
})

translate()
;[apps, user] = await Promise.all([
  fetch('/apps.json').then((r) => r.json()),
  currentUser().catch(() => null),
])
render()
// Links such as /#business (the one to send to clients) and /#account: the texts above may have moved the section.
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView()

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
