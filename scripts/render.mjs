// Turns posts and pages written in markdown into the HTML of onlytools.click. No files and no network here, so
// the same code runs in scripts/build-pages.mjs (static pages) and in the blog Lambda (apps/api/src/blog-public.ts).
// The markdown subset is described at the top of build-pages.mjs.
import { shotSrc } from '../apps/landing/public/i18n.js'
import { T } from '../apps/landing/public/copy.js'
import { demo, leadForm } from './pilot-parts.mjs'
import { APPS, NAV_SCRIPT, siteNav } from './site-nav.mjs'

export { shotSrc }
export const SITE = 'https://onlytools.click'
export const LANGS = ['en', 'uk', 'ru']
export const PREFIX = { en: '', uk: '/uk', ru: '/ru' }

const UI = {
  en: { apps: 'Apps', blog: 'Blog', legal: 'Legal', terms: 'Terms of service', privacy: 'Privacy policy', refunds: 'Refund policy', contacts: 'Contacts', business: 'For business', pilot: 'App pilot in 3 days', plugins: 'ChatGPT plugins', allPosts: 'All posts', blogTitle: 'Only Tools blog', blogText: 'What we build, why we build it that way and what it costs.', home: 'Only Tools' },
  uk: { apps: 'Застосунки', blog: 'Блог', legal: 'Документи', terms: 'Умови використання', privacy: 'Політика конфіденційності', refunds: 'Повернення коштів', contacts: 'Контакти', business: 'Для бізнесу', pilot: 'Пілот застосунку за 3 дні', plugins: 'Плагіни ChatGPT', allPosts: 'Усі дописи', blogTitle: 'Блог Only Tools', blogText: 'Що ми робимо, чому саме так і скільки це коштує.', home: 'Only Tools' },
  ru: { apps: 'Приложения', blog: 'Блог', legal: 'Документы', terms: 'Условия использования', privacy: 'Политика конфиденциальности', refunds: 'Возврат средств', contacts: 'Контакты', business: 'Для бизнеса', pilot: 'Пилот приложения за 3 дня', plugins: 'Плагины ChatGPT', allPosts: 'Все записи', blogTitle: 'Блог Only Tools', blogText: 'Что мы делаем, почему именно так и сколько это стоит.', home: 'Only Tools' },
}

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const localHref = (href, lang) =>
  // The request form is one page too; it takes the language from the link.
  href.startsWith('/access/') ? `${href}&lang=${lang}` :
  // The home page "/" is one page for every language (it switches in place), so it keeps no prefix.
  href.startsWith('/') && href !== '/' && !href.startsWith('//') && !/\.\w+$/.test(href) ? `${PREFIX[lang]}${href}` : href

function inline(text, lang) {
  return esc(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
      const h = localHref(href.replace(/&amp;/g, '&'), lang)
      const ext = /^https?:/.test(h) ? ' rel="noopener"' : ''
      return `<a href="${esc(h)}"${ext}>${label}</a>`
    })
}

export const niceDate = (d, lang) => new Date(`${d}T12:00:00Z`).toLocaleDateString({ en: 'en-GB', uk: 'uk-UA', ru: 'ru-RU' }[lang], { day: 'numeric', month: 'long', year: 'numeric' })

// Opens the page in the visitor's language. A language chosen in the account (the ot_lang cookie) wins on
// every page. Without one the browser language decides, but only on the unprefixed (x-default) URL: a /uk/ or
// /ru/ link opens as it is, so shared links work and Google can index every version.
const langRedirect = (lang, path, alternates) => `<script>
    (function () {
      var urls = ${JSON.stringify(Object.fromEntries(alternates.map((l) => [l, `${PREFIX[l]}/${path}`])))}
      var want = (document.cookie.match(/(?:^|;\\s*)ot_lang=(en|uk|ru)/) || [])[1]${lang === 'en' ? `
        || (navigator.languages || [navigator.language]).map(function (l) { return String(l).toLowerCase().slice(0, 2) })
          .filter(function (l) { return /^(en|uk|ru)$/.test(l) })[0]` : ''}
      if (want && want !== '${lang}' && urls[want]) location.replace(urls[want] + location.search + location.hash)
    })()
  </script>`

/** One sitemap entry per language of a page. */
export const sitemapUrls = (path, alternates, lastmod) => {
  const links = alternates.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${PREFIX[l]}/${path}"/>`).join('')
  return alternates.map((lang) => `  <url><loc>${SITE}${PREFIX[lang]}/${path}</loc><lastmod>${lastmod}</lastmod>${links}</url>`)
}
export const sitemapXml = (urls) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`

/** email: shown on service pages; shot(src, lang): the address of a screenshot, may throw when there is none. */
export function createRenderer({ email, shot = shotSrc }) {
  /** Blocks such as ":::facts": the name, then its lines. */
  function special(name, lines, lang) {
    if (name === 'demo') return demo(lang)
    if (name === 'lead-form') return leadForm(lang, email, localHref('/privacy', lang))
    if (name === 'facts') {
      return `<dl class="facts">${lines.map((l) => l.split(' | ')).map(([v, label]) => `<div><dt>${inline(label, lang)}</dt><dd>${inline(v, lang)}</dd></div>`).join('')}</dl>\n`
    }
    if (name === 'columns') {
      // Two lists; the second starts at its title, "Not included".
      const cut = lines.findIndex((l) => /^(Not included|Не входить|Не входит)$/.test(l))
      if (cut < 1) throw new Error(':::columns needs a second title')
      return `<div class="columns">${[lines.slice(0, cut), lines.slice(cut)].map(([title, ...items]) =>
      `<section><h3>${inline(title, lang)}</h3><ul>${items.map((i) => `<li>${inline(i, lang)}</li>`).join('')}</ul></section>`).join('')}</div>\n`
    }
    throw new Error(`unknown block :::${name}`)
  }


  function render(md, lang) {
    const blocks = md.trim().split(/\n{2,}/)
    let html = ''
    let firstH1 = true
    let firstGallery = true
    for (const b of blocks) {
      const lines = b.split('\n')
      if (lines[0].startsWith(':::')) { html += special(lines[0].slice(3).trim(), lines.slice(1), lang); continue }
      const h = b.match(/^(#{1,3}) (.+)$/)
      if (h && lines.length === 1) {
        const level = h[1].length
        const cls = level === 1 ? 'ot-h1' : level === 2 ? 'ot-h2' : 'ot-h3'
        const idm = h[2].match(/^(.*?)\s*\{#([\w-]+)\}$/)
        const id = idm ? idm[2] : level === 1 && firstH1 ? 'top' : ''
        html += `<h${level} class="${cls}"${id ? ` id="${id}"` : ''}>${inline(idm ? idm[1] : h[2], lang)}</h${level}>\n`
        if (level === 1) firstH1 = false
        continue
      }
      if (lines.every((l) => /^- /.test(l))) {
        const items = lines.map((l) => l.slice(2))
        const cards = items.every((i) => /^\*\*/.test(i))
        html += `<ul class="${cards ? 'features' : 'list'}">${items.map((i) => `<li>${inline(i, lang)}</li>`).join('')}</ul>\n`
        continue
      }
      if (lines.every((l) => /^\d+\. /.test(l))) {
        html += `<ol class="steps">${lines.map((l) => `<li>${inline(l.replace(/^\d+\. /, ''), lang)}</li>`).join('')}</ol>\n`
        continue
      }
      if (lines.every((l) => /^!\[[^\]]*\]\([^)]+\)$/.test(l.trim()))) {
        const shots = lines.map((l) => l.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/))
        const figs = shots.map(([, alt, src], n) => {
          const wide = /-desktop\.\w+$/.test(src)
          // The first gallery on a page is near the top: load it right away; the rest wait for the scroll.
          const load = firstGallery && n < 3 ? 'eager' : 'lazy'
          const size = wide ? 'width="1600" height="1000"' : 'width="780" height="1328"'
          return `<figure class="shot${wide ? ' shot--wide' : ''}"><img src="${esc(shot(src, lang))}" alt="${esc(alt)}" ${size} loading="${load}" decoding="async">${alt ? `<figcaption>${inline(alt, lang)}</figcaption>` : ''}</figure>`
        })
        html += `<div class="shots${shots.length === 1 ? ' shots--one' : ''}">${figs.join('')}</div>\n`
        firstGallery = false
        continue
      }
      const ctas = b.trim().match(/^(\*\*\[[^\]]+\]\([^)]+\)\*\*\s*)+$/)
      if (ctas) {
        const btns = [...b.matchAll(/\*\*\[([^\]]+)\]\(([^)]+)\)\*\*/g)].map(([, label, href], i) =>
          `<a class="ot-btn${i ? ' ot-btn--outline' : ''}" href="${esc(localHref(href, lang))}">${esc(label)}</a>`)
        html += `<p class="cta">${btns.join('')}</p>\n`
        continue
      }
      html += `<p>${inline(lines.join(' '), lang)}</p>\n`
    }
    return html
  }

  /** schema.org description of a service page; "<" is escaped so the text cannot close the script tag. */
  const serviceData = ({ url, meta }) => JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: meta.service,
    serviceType: meta.service,
    description: meta.description,
    url,
    provider: { '@type': 'Organization', name: 'Only Tools', url: `${SITE}/`, email: email },
  }).replace(/</g, '\\u003c')

  function page({ lang, path, meta, body, html, alternates }) {
    const ui = UI[lang]
    const url = `${SITE}${PREFIX[lang]}/${path}`
    const app = meta.app || 'hub'
    const hreflang = LANGS.filter((l) => alternates.includes(l))
      .map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${PREFIX[l]}/${path}">`).join('\n  ')
    const main = alternates.includes('en') ? 'en' : alternates[0]
    const link = (p, label) => `<a href="${PREFIX[lang]}/${p}">${esc(label)}</a>`
    return `<!doctype html>
<html lang="${lang}" data-app="${esc(app)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  ${langRedirect(lang, path, alternates)}
  <title>${esc(meta.title)}</title>
  <meta name="description" content="${esc(meta.description)}">
  <link rel="canonical" href="${url}">
  ${hreflang}
  <link rel="alternate" hreflang="x-default" href="${SITE}${PREFIX[main]}/${path}">
  <meta property="og:type" content="${meta.kind === 'post' ? 'article' : 'website'}">
  <meta property="og:title" content="${esc(meta.title)}">
  <meta property="og:description" content="${esc(meta.description)}">
  <meta property="og:url" content="${url}">${meta.image ? `\n  <meta property="og:image" content="${SITE}${esc(shot(meta.image, lang))}">\n  <meta name="twitter:card" content="summary_large_image">` : ''}
${meta.date ? `  <meta property="article:published_time" content="${meta.date}">\n` : ''}  <meta property="og:site_name" content="Only Tools">
  <meta name="theme-color" content="#fff8f1" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#17141f" media="(prefers-color-scheme: dark)">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="apple-mobile-web-app-title" content="Only Tools">
  <link rel="manifest" href="/manifest.webmanifest">${meta.service ? `\n  <script type="application/ld+json">${serviceData({ url, meta })}</script>` : ''}
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/icon-180.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Nunito:wght@500;600;700;800;900&display=swap">
  <link rel="stylesheet" href="/only-tools.css">
  <link rel="stylesheet" href="/landing.css">
  <link rel="stylesheet" href="/pages.css">${meta.kind === 'sales' || meta.kind === 'blog' ? '\n  <link rel="stylesheet" href="/pilot.css">' : ''}
  <script defer src="https://onlytools.click/hit.js"></script>
</head>
<body class="ot-root page page--${esc(meta.kind || 'page')}">
<div class="ot-shell">
  <div class="ot-layout">
    ${siteNav(lang, path)}
    <main class="ot-main">
      <div class="ot-content">
        <article class="page-body">
${html ?? render(body, lang)}${meta.date ? `<p class="post-date"><time datetime="${meta.date}">${niceDate(meta.date, lang)}</time></p>\n` : ''}        </article>
        <footer class="page-foot">
          <nav aria-label="${esc(ui.apps)}"><b>${esc(ui.apps)}</b>${APPS.map((a) => link(a.id, a.name)).join('')}</nav>
          <nav aria-label="${esc(ui.blog)}"><b>${esc(ui.blog)}</b>${link('blog', ui.allPosts)}${link('blog/car-service-history', T[lang]['foot.b1'])}${link('blog/calorie-counting-ukrainian-products', T[lang]['foot.b2'])}</nav>
          <nav aria-label="${esc(ui.business)}"><b>${esc(ui.business)}</b>${link('pilot', ui.pilot)}${link('chatgpt-plugins', ui.plugins)}</nav>
          <nav aria-label="${esc(ui.legal)}"><b>${esc(ui.legal)}</b>${link('terms', ui.terms)}${link('privacy', ui.privacy)}${link('refunds', ui.refunds)}${link('contacts', ui.contacts)}</nav>
          <p class="ot-caption">© ${new Date().getFullYear()} Only Tools · onlytools.click</p>
        </footer>
      </div>
    </main>
  </div>
</div>
${NAV_SCRIPT}${meta.kind === 'sales' ? '\n<script type="module" src="/pilot.js"></script>' : ''}
</body>
</html>
`
  }

  /** The /blog page of one language. posts: [{ path, title, description, date }], in any order. */
  function blogPage(lang, posts, alternates = LANGS) {
    const ui = UI[lang]
    const sorted = [...posts].sort((a, b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path))
    const html = `<h1 class="ot-h1" id="top">${esc(ui.blogTitle)}</h1>\n<p>${esc(ui.blogText)}</p>\n<div class="posts">${sorted.map((p) =>
    `<a class="post-link" href="${PREFIX[lang]}/${p.path}"><time datetime="${p.date}">${niceDate(p.date, lang)}</time><b>${esc(p.title)}</b><span>${esc(p.description)}</span></a>`).join('\n')}</div>\n`
    return page({ lang, path: 'blog', meta: { title: ui.blogTitle, description: ui.blogText, app: 'hub', kind: 'blog' }, html, alternates })
  }

  return { render, page, blogPage }
}
