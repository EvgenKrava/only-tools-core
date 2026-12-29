// Blog posts. They are written in the admin panel (index.ts) and read by the public blog (blog-public.ts).
// One table row per post: pk = the last part of its address, the texts of each language inside.
import {
  DeleteItemCommand, DynamoDBClient, GetItemCommand, PutItemCommand, ScanCommand, type AttributeValue,
} from '@aws-sdk/client-dynamodb'
import { LANGS, SITE, createRenderer, shotSrc, type Lang, type Meta } from '../../../scripts/render.mjs'
import { HttpError } from './roles'

export interface PostText { title: string; description: string; body: string }
export interface Post {
  slug: string
  /** Shown on the page, decides the order of the list. */
  date: string
  status: 'draft' | 'published'
  /** Colour of the page: hub, car, money, food, gig (business). */
  app: string
  texts: Partial<Record<Lang, PostText>>
  updatedAt: string
}
export type PostInput = Omit<Post, 'updatedAt'>

const ACCENTS = ['hub', 'car', 'money', 'food', 'gig']
const MAX = { title: 160, description: 300, body: 40_000 }
// "new" is the admin's address for an unsaved post.
const RESERVED = ['new', 'index', 'sitemap']
export const isSlug = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 80 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && !RESERVED.includes(v)

/** The picture messengers show next to a link: the app's own, or the site's. */
const OG: Record<string, string> = { car: '/shots/carlog/og.jpg', money: '/shots/moneylog/og.jpg', food: '/shots/foodlog/og.jpg' }

const { page, blogPage, render } = createRenderer({ email: '' })
export const langsOf = (p: Pick<Post, 'texts'>): Lang[] => LANGS.filter((l) => p.texts[l])

/** Search engines and the list need a short text; without one the first paragraph serves. */
export function describe(t: PostText): string {
  if (t.description) return t.description
  const first = t.body.split(/\n{2,}/).map((b) => b.trim()).find((b) => b && !/^(#|- |\d+\. |!\[|:::|\*\*\[)/.test(b)) ?? t.title
  const plain = first.replace(/\n/g, ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|`/g, '')
  return plain.length <= 160 ? plain : `${plain.slice(0, 159).replace(/\s+\S*$/, '')}…`
}

const images = (body: string) => [...body.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]!)

export function postHtml(p: PostInput, lang: Lang): string {
  const t = p.texts[lang]!
  const meta: Meta = { title: `${t.title} | Only Tools`, description: describe(t), app: p.app, kind: 'post', date: p.date, image: OG[p.app] ?? '/og.jpg' }
  return page({ lang, path: `blog/${p.slug}`, meta, body: `# ${t.title}\n\n${t.body}`, alternates: langsOf(p) })
}

export const listHtml = (posts: Post[], lang: Lang): string =>
  blogPage(lang, posts.filter((p) => p.texts[lang]).map((p) => ({ path: `blog/${p.slug}`, date: p.date, title: p.texts[lang]!.title, description: describe(p.texts[lang]!) })))

function checkBody(lang: Lang, body: string) {
  const bad = (what: string) => new HttpError(400, `${lang.toUpperCase()}: ${what}`)
  for (const [, name] of body.matchAll(/^:::\s*(\S*)/gm)) if (name !== 'facts' && name !== 'columns') throw bad(`unknown block :::${name}`)
  for (const src of images(body)) if (!/^\/shots\/[\w./-]+$/.test(src)) throw bad(`a picture must be one from the site (/shots/...): ${src}`)
  for (const [, href] of body.replace(/!\[[^\]]*\]\([^)]+\)/g, '').matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    if (!/^(https?:\/\/|mailto:|\/(?!\/)|#)/.test(href!)) throw bad(`a link must start with https:// or /: ${href}`)
  }
  try { render(body, lang) } catch (e) { throw bad((e as Error).message) }
}

/** Checks what the editor sent. A draft may be unfinished; a published post may not. */
export function parsePost(slug: unknown, raw: unknown): PostInput {
  if (!isSlug(slug)) throw new HttpError(400, 'The address may have small Latin letters, digits and hyphens.')
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const date = String(b.date ?? '')
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || new Date(`${date}T12:00:00Z`).toJSON()?.slice(0, 10) !== date) throw new HttpError(400, 'Pick a date.')
  const status = b.status === 'published' ? 'published' : 'draft'
  const app = ACCENTS.includes(b.app as string) ? (b.app as string) : 'hub'
  const given = (b.texts && typeof b.texts === 'object' ? b.texts : {}) as Record<string, Record<string, unknown> | undefined>
  const texts: Post['texts'] = {}
  for (const lang of LANGS) {
    const field = (k: keyof PostText) => {
      const v = typeof given[lang]?.[k] === 'string' ? (given[lang]![k] as string).replace(/\r\n/g, '\n').trim() : ''
      if (v.length > MAX[k]) throw new HttpError(400, `${lang.toUpperCase()}: too long, at most ${MAX[k]} characters.`)
      return k === 'body' ? v : v.replace(/\s+/g, ' ')
    }
    const t = { title: field('title'), description: field('description'), body: field('body') }
    if (!t.title && !t.description && !t.body) continue
    if (status === 'published' && (!t.title || !t.body)) throw new HttpError(400, `${lang.toUpperCase()}: add ${t.title ? 'the text' : 'a title'} or clear this language.`)
    checkBody(lang, t.body)
    texts[lang] = t
  }
  if (status === 'published' && !langsOf({ texts }).length) throw new HttpError(400, 'Write the post in at least one language.')
  return { slug, date, status, app, texts }
}

/** Screenshots are per language; a missing one would be a hole in the page. */
export async function checkShots(p: PostInput): Promise<void> {
  const srcs = langsOf(p).flatMap((l) => images(p.texts[l]!.body).map((src) => shotSrc(src, l)))
  await Promise.all([...new Set(srcs)].map(async (src) => {
    const res = await fetch(SITE + src, { method: 'HEAD' })
    if (!res.ok) throw new HttpError(400, `No such picture on the site: ${src}`)
  }))
}

// ---- storage ----
const ddb = new DynamoDBClient({})
const TABLE = () => process.env.POSTS_TABLE!

export const toItem = (p: Post): Record<string, AttributeValue> => ({
  pk: { S: p.slug }, date: { S: p.date }, status: { S: p.status }, app: { S: p.app }, updatedAt: { S: p.updatedAt },
  texts: { S: JSON.stringify(p.texts) },
})
export const fromItem = (i: Record<string, AttributeValue>): Post => ({
  slug: i.pk!.S!, date: i.date!.S!, status: i.status!.S as Post['status'], app: i.app!.S!, updatedAt: i.updatedAt!.S!,
  texts: JSON.parse(i.texts!.S!) as Post['texts'],
})

/** Every post, newest first. */
export async function listPosts(): Promise<Post[]> {
  const items: Record<string, AttributeValue>[] = []
  let start: Record<string, AttributeValue> | undefined
  do {
    const out = await ddb.send(new ScanCommand({ TableName: TABLE(), ExclusiveStartKey: start }))
    items.push(...(out.Items ?? []))
    start = out.LastEvaluatedKey
  } while (start)
  return items.map(fromItem).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
}

export async function getPost(slug: string): Promise<Post | null> {
  const out = await ddb.send(new GetItemCommand({ TableName: TABLE(), Key: { pk: { S: slug } } }))
  return out.Item ? fromItem(out.Item) : null
}

/** create: refuses to replace a post that already has this address. */
export async function savePost(p: PostInput, create: boolean, now = new Date()): Promise<Post> {
  const post: Post = { ...p, updatedAt: now.toISOString() }
  try {
    await ddb.send(new PutItemCommand({
      TableName: TABLE(), Item: toItem(post), ConditionExpression: create ? 'attribute_not_exists(pk)' : 'attribute_exists(pk)',
    }))
  } catch (e) {
    if ((e as { name?: string }).name !== 'ConditionalCheckFailedException') throw e
    throw new HttpError(409, create ? 'A post with this address already exists.' : 'This post was deleted.')
  }
  return post
}

export const deletePost = (slug: string) => ddb.send(new DeleteItemCommand({ TableName: TABLE(), Key: { pk: { S: slug } } }))
