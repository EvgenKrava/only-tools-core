// The posts written before the blog moved to the database, as files: seed/posts/<lang>/<slug>.md.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const DIR = join(import.meta.dirname, 'posts')

export function seedPosts() {
  const posts = new Map()
  for (const lang of ['en', 'uk', 'ru']) {
    for (const f of readdirSync(join(DIR, lang)).filter((f) => f.endsWith('.md'))) {
      const slug = f.replace(/\.md$/, '')
      const m = readFileSync(join(DIR, lang, f), 'utf8').match(/^---\n([\s\S]*?)\n---\n\s*# (.+)\n([\s\S]*)$/)
      if (!m) throw new Error(`${lang}/${f}: needs frontmatter and a # title`)
      const meta = Object.fromEntries(m[1].split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]))
      const post = posts.get(slug) ?? { slug, date: meta.date, status: 'published', app: meta.app, texts: {} }
      post.texts[lang] = { title: m[2].trim(), description: meta.description, body: m[3].trim() }
      posts.set(slug, post)
    }
  }
  return [...posts.values()]
}
