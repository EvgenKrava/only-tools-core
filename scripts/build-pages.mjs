#!/usr/bin/env node
// Builds the public content pages of onlytools.click (app pages, blog, legal) from
// apps/landing/content/<lang>/<path>.md into <out>/<path>/index.html (English at the root,
// Ukrainian under /uk/, Russian under /ru/), and writes <out>/sitemap.xml with hreflang links.
//
// Markdown subset: frontmatter (title, description, app, kind, image), # / ## / ### headings, paragraphs,
// "- " and "1. " lists, **bold**, [links](/path). A paragraph made only of ![caption](/shots/x.webp)
// lines becomes a screenshot gallery (one image = a single wide shot). Frontmatter `service` (its name) adds
// schema.org Service data for search engines. Frontmatter `image` is og:image. A paragraph made only of **[label](url)** items
// becomes a row of buttons. A list whose items all start with **bold** becomes feature cards.
// Blocks starting with ":::": facts ("value | label" lines), columns (two titled lists), demo and lead-form
// (scripts/pilot-parts.mjs). Posts (kind: post) need a `date`; /blog lists them, newest first.
// Internal links ("/carlog") point to the same language version of that page.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { shotSrc } from '../apps/landing/public/i18n.js'
import { T } from '../apps/landing/public/copy.js'
import { demo, leadForm } from './pilot-parts.mjs'
import { APPS, NAV_SCRIPT, PAYMENTS, siteNav, withSiteNav } from './site-nav.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CONTENT = join(ROOT, 'apps/landing/content')
const OUT = process.argv[2] ?? join(ROOT, 'apps/landing/dist')
const SITE = 'https://onlytools.click'
const LANGS = ['en', 'uk', 'ru']
const PREFIX = { en: '', uk: '/uk', ru: '/ru' }
const LASTMOD = new Date().toISOString().slice(0, 10)
const BUSINESS = JSON.parse(readFileSync(join(CONTENT, 'business.json'), 'utf8'))
// The seller's personal details are kept out of this public repository, see the comment in business.json.
if (process.env.SELLER_FILE && existsSync(process.env.SELLER_FILE)) Object.assign(BUSINESS, JSON.parse(readFileSync(process.env.SELLER_FILE, 'utf8')))
const TO_FILL = { en: '[to be filled]', uk: '[буде заповнено]', ru: '[будет заполнено]' }
const missing = new Set()
/** {{name}} → business.json value: "name_<lang>" first, then "name"; empty values render a visible marker. */
const fill = (md, lang) => md.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  const v = BUSINESS[`${k}_${lang}`] ?? BUSINESS[k]
  if (v === undefined) throw new Error(`unknown placeholder {{${k}}}`)
  if (!v) { missing.add(k); return TO_FILL[lang] }
  return v
})

const UI = {
  en: { apps: 'Apps', blog: 'Blog', legal: 'Legal', terms: 'Terms of service', privacy: 'Privacy policy', refunds: 'Refund policy', contacts: 'Contacts', business: 'For business', pilot: 'App pilot in 3 days', plugins: 'ChatGPT plugins', allPosts: 'All posts', blogTitle: 'Only Tools blog', blogText: 'What we build, why we build it that way and what it costs.', home: 'Only Tools' },
  uk: { apps: 'Застосунки', blog: 'Блог', legal: 'Документи', terms: 'Умови використання', privacy: 'Політика конфіденційності', refunds: 'Повернення коштів', contacts: 'Контакти', business: 'Для бізнесу', pilot: 'Пілот застосунку за 3 дні', plugins: 'Плагіни ChatGPT', allPosts: 'Усі дописи', blogTitle: 'Блог Only Tools', blogText: 'Що ми робимо, чому саме так і скільки це коштує.', home: 'Only Tools' },
  ru: { apps: 'Приложения', blog: 'Блог', legal: 'Документы', terms: 'Условия использования', privacy: 'Политика конфиденциальности', refunds: 'Возврат средств', contacts: 'Контакты', business: 'Для бизнеса', pilot: 'Пилот приложения за 3 дня', plugins: 'Плагины ChatGPT', allPosts: 'Все записи', blogTitle: 'Блог Only Tools', blogText: 'Что мы делаем, почему именно так и сколько это стоит.', home: 'Only Tools' },
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.md') ? [p] : []
  })
}

function parse(file) {
  const raw = readFileSync(file, 'utf8')
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  if (!m) throw new Error(`${file}: missing frontmatter`)
  const meta = Object.fromEntries(m[1].split('\n').filter(Boolean).map((l) => {
    const i = l.indexOf(':')
    return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
  }))
  for (const k of ['title', 'description']) if (!meta[k]) throw new Error(`${file}: no ${k}`)
  if (meta.kind === 'post' && !/^\d{4}-\d\d-\d\d$/.test(meta.date ?? '')) throw new Error(`${file}: a post needs a date (YYYY-MM-DD)`)
  if (/ПРОВЕРИТЬ/.test(raw)) throw new Error(`${file}: unresolved [ПРОВЕРИТЬ]`)
  return { meta, body: m[2] }
}

/** Screenshots are per language (/shots/<app>/<lang>/…); a missing one fails the build. */
const shot = (src, lang) => {
  const p = shotSrc(src, lang)
  if (!existsSync(join(ROOT, 'apps/landing/public', p))) throw new Error(`missing screenshot ${p}`)
  return p
}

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

/** Blocks such as ":::facts": the name, then its lines. */
function special(name, lines, lang) {
  if (name === 'demo') return demo(lang)
  if (name === 'lead-form') return leadForm(lang, BUSINESS.email, localHref('/privacy', lang))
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

const niceDate = (d, lang) => new Date(`${d}T12:00:00Z`).toLocaleDateString({ en: 'en-GB', uk: 'uk-UA', ru: 'ru-RU' }[lang], { day: 'numeric', month: 'long', year: 'numeric' })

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
  provider: { '@type': 'Organization', name: 'Only Tools', url: `${SITE}/`, email: BUSINESS.email },
}).replace(/</g, '\\u003c')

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

function page({ lang, path, meta, body, html, alternates }) {
  const ui = UI[lang]
  const url = `${SITE}${PREFIX[lang]}/${path}`
  const app = meta.app || 'hub'
  const hreflang = LANGS.filter((l) => alternates.includes(l))
    .map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${PREFIX[l]}/${path}">`).join('\n  ')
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
  <link rel="alternate" hreflang="x-default" href="${SITE}/${path}">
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
${html ?? render(fill(body, lang), lang)}${meta.date ? `<p class="post-date"><time datetime="${meta.date}">${niceDate(meta.date, lang)}</time></p>\n` : ''}        </article>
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

// Collect pages: path -> { lang -> parsed }
const pages = new Map()
for (const lang of LANGS) {
  const dir = join(CONTENT, lang)
  for (const file of walk(dir)) {
    const path = relative(dir, file).replace(/\.md$/, '')
    if (!pages.has(path)) pages.set(path, {})
    pages.get(path)[lang] = parse(file)
  }
}

// /blog: the list of posts in each language.
pages.set('blog', Object.fromEntries(LANGS.map((lang) => {
  const ui = UI[lang]
  const posts = [...pages].filter(([, p]) => p[lang]?.meta.kind === 'post').map(([path, p]) => ({ path, ...p[lang].meta }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.path.localeCompare(b.path))
  const html = `<h1 class="ot-h1" id="top">${esc(ui.blogTitle)}</h1>\n<p>${esc(ui.blogText)}</p>\n<div class="posts">${posts.map((p) =>
    `<a class="post-link" href="${PREFIX[lang]}/${p.path}"><time datetime="${p.date}">${niceDate(p.date, lang)}</time><b>${esc(p.title.replace(/ \| Only Tools$/, ''))}</b><span>${esc(p.description)}</span></a>`).join('\n')}</div>\n`
  return [lang, { meta: { title: ui.blogTitle, description: ui.blogText, app: 'hub', kind: 'blog' }, html }]
})))

// The home page's texts live in copy.js: the English ones go into the HTML, so it reads well before the script runs.
const homeFile = join(OUT, 'index.html')
if (existsSync(homeFile)) {
  writeFileSync(homeFile, readFileSync(homeFile, 'utf8').replace(/(<(\w+)\b[^>]*\sdata-t="([^"]+)"[^>]*>)(?=<\/\2>)/g, (tag, _all, _name, key) => {
    if (!T.en[key]) throw new Error(`copy.js has no text ${key}`)
    return tag + esc(T.en[key])
  }))
}

// The hand-written home page, /plus/ and /access/ get the same shared nav as the generated pages.
for (const [file, active] of [['index.html', 'home'], [join('plus', 'index.html'), 'plus'], [join('access', 'index.html'), null]]) {
  const f = join(OUT, file)
  if (existsSync(f)) writeFileSync(f, withSiteNav(readFileSync(f, 'utf8'), active))
}

const sitemap = [`  <url><loc>${SITE}/</loc><lastmod>${LASTMOD}</lastmod></url>`]
// Hand-written pages that ship from apps/landing/public (e.g. /plus/) go in the sitemap when present.
for (const extra of PAYMENTS ? ['plus'] : []) {
  if (existsSync(join(OUT, extra, 'index.html'))) sitemap.push(`  <url><loc>${SITE}/${extra}/</loc><lastmod>${LASTMOD}</lastmod></url>`)
}
for (const [path, byLang] of [...pages].sort()) {
  const alternates = LANGS.filter((l) => byLang[l])
  for (const lang of alternates) {
    const out = join(OUT, PREFIX[lang], path, 'index.html')
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, page({ lang, path, ...byLang[lang], alternates }))
    const links = alternates.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${PREFIX[l]}/${path}"/>`).join('')
    sitemap.push(`  <url><loc>${SITE}${PREFIX[lang]}/${path}</loc><lastmod>${LASTMOD}</lastmod>${links}</url>`)
  }
}
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${sitemap.join('\n')}
</urlset>
`)
console.log(`built ${sitemap.length - 1} pages into ${OUT}`)
if (missing.size && process.env.REQUIRE_SELLER) throw new Error(`seller details missing: ${[...missing].join(', ')}. Fill ${process.env.SELLER_FILE}`)
if (missing.size) console.warn(`business.json still has empty values: ${[...missing].join(', ')}`)
