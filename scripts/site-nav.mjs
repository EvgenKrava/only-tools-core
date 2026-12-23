// The one navigation of onlytools.click: a bar at the top of every page (the home page, /plus/ and the
// generated app, blog and legal pages) with an "Apps" menu that opens as a grouped list. build-pages.mjs puts it
// in place of the page's <nav class="ot-nav">. Texts carry all three languages in data attributes, so
// /nav.js can switch them on the pages that change language in place.

const P = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
const ICON = {
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  car: '<path d="M5 17h14v-5l-2-5H7l-2 5v5z"/><path d="M5 12h14"/><circle cx="8" cy="17" r="2"/><circle cx="16" cy="17" r="2"/>',
  money: '<path d="M3 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2"/><rect x="3" y="7" width="18" height="12" rx="2"/><path d="M16 13h2"/>',
  food: '<path d="M12 21c-5 0-8-4-8-9 0-3 2-5 4-5 1.5 0 2.5.7 4 .7S14.5 7 16 7c2 0 4 2 4 5 0 5-3 9-8 9z"/><path d="M12 7c0-2 1-4 3-4"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  business: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  chat: '<path d="M4 5h16v11H10l-4 4v-4H4z"/>',
  blog: '<path d="M5 4h14v16H5zM9 9h6M9 13h6"/>',
  admin: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01"/>',
}
const svg = (id) => `<svg class="ot-icon" viewBox="0 0 24 24" ${P} aria-hidden="true">${ICON[id]}</svg>`

const LABEL = {
  apps: { en: 'Apps', uk: 'Застосунки', ru: 'Приложения' },
  menu: { en: 'Menu', uk: 'Меню', ru: 'Меню' },
  business: { en: 'For business', uk: 'Для бізнесу', ru: 'Для бизнеса' },
  pilot: { en: 'An app for your business', uk: 'Застосунок для бізнесу', ru: 'Приложение для бизнеса' },
  pilotText: { en: 'A pilot in 3 days', uk: 'Пілот за 3 дні', ru: 'Пилот за 3 дня' },
  plugins: { en: 'ChatGPT plugins', uk: 'Плагіни ChatGPT', ru: 'Плагины ChatGPT' },
  blog: { en: 'Blog', uk: 'Блог', ru: 'Блог' },
  faq: { en: 'Questions', uk: 'Запитання', ru: 'Вопросы' },
  account: { en: 'Account and language', uk: 'Акаунт і мова', ru: 'Аккаунт и язык' },
  admin: { en: 'Admin panel', uk: 'Адмін-панель', ru: 'Админ-панель' },
  signIn: { en: 'Sign in', uk: 'Увійти', ru: 'Войти' },
}
const PREFIX = { en: '', uk: '/uk', ru: '/ru' }
/** Only Tools Plus and donations. Paused by the owner (2026-11-27) until monobank production payments work.
 *  Also switch PAYMENTS in apps/landing/public/landing.js and payments_enabled in infra/main. */
export const PAYMENTS = false
export const APPS = [
  { id: 'carlog', name: 'CarLog', accent: 'car', text: { en: 'Car service book', uk: 'Сервісна книжка авто', ru: 'Сервисная книжка авто' } },
  { id: 'moneylog', name: 'MoneyLog', accent: 'money', text: { en: 'Spending and budgets', uk: 'Витрати й бюджети', ru: 'Траты и бюджеты' } },
  { id: 'foodlog', name: 'FoodLog', accent: 'food', text: { en: 'Calorie tracker', uk: 'Трекер калорій', ru: 'Трекер калорий' } },
]

/** active: 'home' | 'plus' | a page path such as 'carlog' | null (blog, legal). */
export function siteNav(lang = 'en', active = null) {
  const say = (texts, cls = '') => `<span${cls ? ` class="${cls}"` : ''} data-en="${texts.en}" data-uk="${texts.uk}" data-ru="${texts.ru}">${texts[lang]}</span>`
  const on = (id) => (id === active ? ' aria-current="page"' : '')
  const row = (href, icon, accent, title, text, attrs = '') =>
    `<a class="menu__row" href="${href}"${attrs}><span class="menu__icon" data-app="${accent}">${svg(icon)}</span><span class="menu__text"><b>${title}</b>${text ? say(text) : ''}</span></a>`
  const apps = APPS.map((a) => row(`${PREFIX[lang]}/${a.id}`, a.accent, a.accent, a.name, a.text, ` data-path="/${a.id}"${on(a.id)}`)).join('')
  return `<header class="site-head">
      <nav class="site-head__in" aria-label="Main">
        <a class="ot-brand" href="/"><b class="ot-logo" aria-hidden="true"><i></i><i></i><i></i><i></i></b><span>Only Tools</span></a>
        <details class="menu" name="site-menu">
          <summary class="site-head__link">${say(LABEL.apps, 'menu__wide')}${say(LABEL.menu, 'menu__narrow')}<svg class="ot-icon menu__chev" viewBox="0 0 24 24" ${P} aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></summary>
          <div class="menu__panel">
            <div class="menu__group">${apps}</div>
            <div class="menu__group menu__narrow">
              ${row(`${PREFIX[lang]}/pilot`, 'business', 'hub', say(LABEL.pilot), LABEL.pilotText, ` data-path="/pilot"${on('pilot')}`)}
              ${row(`${PREFIX[lang]}/chatgpt-plugins`, 'chat', 'hub', say(LABEL.plugins), null, ` data-path="/chatgpt-plugins"${on('chatgpt-plugins')}`)}
              ${row(`${PREFIX[lang]}/blog`, 'blog', 'hub', say(LABEL.blog), null, ` data-path="/blog"${on('blog')}`)}
              ${row('/#faq', 'help', 'hub', say(LABEL.faq))}
              ${PAYMENTS ? row('/plus/', 'star', 'hub', 'Only Tools Plus', null, on('plus')) : ''}
              ${row('/#account', 'user', 'hub', say(LABEL.account))}
            </div>
            <div class="menu__group" data-admin hidden>${row('/admin', 'admin', 'hub', say(LABEL.admin))}</div>
          </div>
        </details>
        <a class="site-head__link menu__wide" href="${PREFIX[lang]}/pilot" data-path="/pilot"${on('pilot')}>${say(LABEL.business)}</a>
        <a class="site-head__link menu__wide" href="${PREFIX[lang]}/blog" data-path="/blog"${on('blog')}>${say(LABEL.blog)}</a>
        <a class="site-head__link menu__wide" href="/#faq">${say(LABEL.faq)}</a>
        ${PAYMENTS ? `<a class="site-head__link menu__wide" href="/plus/"${on('plus')}>Plus</a>` : ''}
        <a class="site-head__link menu__wide" href="/admin" data-admin hidden>${say(LABEL.admin)}</a>
        <a class="site-head__link menu__wide site-head__account" href="/#account">${say(LABEL.account)}</a>
        <a class="ot-btn ot-btn--sm site-head__sign" id="nav-sign" href="/#account">${say(LABEL.signIn)}</a>
      </nav>
    </header>`
}

/** Replaces the page's <nav class="ot-nav">…</nav> with the shared bar and loads its script. */
export function withSiteNav(html, active) {
  const re = /<nav class="ot-nav"[\s\S]*?<\/nav>/
  if (!re.test(html)) throw new Error('page has no <nav class="ot-nav">')
  return html.replace(re, siteNav('en', active)).replace('</body>', `${NAV_SCRIPT}\n</body>`)
}
export const NAV_SCRIPT = '<script type="module" src="/nav.js"></script>'
