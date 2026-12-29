#!/usr/bin/env node
// Builds the static content pages of onlytools.click (app pages, business, legal; not the blog) from
// apps/landing/content/<lang>/<path>.md into <out>/<path>/index.html (English at the root,
// Ukrainian under /uk/, Russian under /ru/), and writes <out>/sitemap.xml with hreflang links.
//
// Markdown subset: frontmatter (title, description, app, kind, image), # / ## / ### headings, paragraphs,
// "- " and "1. " lists, **bold**, [links](/path). A paragraph made only of ![caption](/shots/x.webp)
// lines becomes a screenshot gallery (one image = a single wide shot). Frontmatter `service` (its name) adds
// schema.org Service data for search engines. Frontmatter `image` is og:image. A paragraph made only of **[label](url)** items
// becomes a row of buttons. A list whose items all start with **bold** becomes feature cards.
// Blocks starting with ":::": facts ("value | label" lines), columns (two titled lists), demo and lead-form
// (scripts/pilot-parts.mjs). The HTML itself is made in scripts/render.mjs, shared with the blog.
// Internal links ("/carlog") point to the same language version of that page.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { shotSrc } from '../apps/landing/public/i18n.js'
import { T } from '../apps/landing/public/copy.js'
import { LANGS, PREFIX, SITE, createRenderer, esc, sitemapUrls, sitemapXml } from './render.mjs'
import { PAYMENTS, withSiteNav } from './site-nav.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CONTENT = join(ROOT, 'apps/landing/content')
const OUT = process.argv[2] ?? join(ROOT, 'apps/landing/dist')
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
  // Blog posts are not files: they are written in the admin and served by apps/api/src/blog-public.ts.
  if (meta.kind === 'post') throw new Error(`${file}: posts live in the database, write them in the admin panel`)
  if (/ПРОВЕРИТЬ/.test(raw)) throw new Error(`${file}: unresolved [ПРОВЕРИТЬ]`)
  return { meta, body: m[2] }
}

/** Screenshots are per language (/shots/<app>/<lang>/…); a missing one fails the build. */
const shot = (src, lang) => {
  const p = shotSrc(src, lang)
  if (!existsSync(join(ROOT, 'apps/landing/public', p))) throw new Error(`missing screenshot ${p}`)
  return p
}

const { page } = createRenderer({ email: BUSINESS.email, shot })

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
    const { meta, body } = byLang[lang]
    writeFileSync(out, page({ lang, path, meta, body: fill(body, lang), alternates }))
  }
  sitemap.push(...sitemapUrls(path, alternates, LASTMOD))
}
writeFileSync(join(OUT, 'sitemap.xml'), sitemapXml(sitemap))
console.log(`built ${sitemap.length - 1} pages into ${OUT}`)
if (missing.size && process.env.REQUIRE_SELLER) throw new Error(`seller details missing: ${[...missing].join(', ')}. Fill ${process.env.SELLER_FILE}`)
if (missing.size) console.warn(`business.json still has empty values: ${[...missing].join(', ')}`)
