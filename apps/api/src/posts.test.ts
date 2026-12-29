import { beforeEach, describe as suite, expect, it, vi } from 'vitest'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { seedPosts } from '../seed/parse.mjs'
import { handler, parsePath } from './blog-public'
import { describe, fromItem, parsePost, postHtml, toItem, type Post } from './posts'

const post = (over: Partial<Post> = {}): Post => ({
  slug: 'hello', date: '2026-12-29', status: 'published', app: 'hub', updatedAt: '2026-12-29T10:00:00.000Z',
  texts: { ru: { title: 'Привет', description: '', body: 'Первый **абзац** со [ссылкой](/carlog).\n\n- один\n- два' } }, ...over,
})
let rows: Post[] = []
beforeEach(() => {
  rows = []
  vi.spyOn(DynamoDBClient.prototype, 'send').mockImplementation(async (cmd: any) =>
    cmd.constructor.name === 'ScanCommand' ? { Items: rows.map(toItem) } : { Item: rows.filter((r) => r.slug === cmd.input.Key.pk.S).map(toItem)[0] })
})
const get = (rawPath: string) => handler({ rawPath } as APIGatewayProxyEventV2)

suite('saving', () => {
  it('accepts every post that was on the site before', () => {
    const all = seedPosts()
    expect(all.length).toBeGreaterThanOrEqual(5)
    for (const p of all) {
      const parsed = parsePost(p.slug, p)
      expect(Object.keys(parsed.texts)).toEqual(['en', 'uk', 'ru'])
      expect(parsed.app).toBe(p.app)
    }
  })
  it('lets a draft be unfinished but not a published post', () => {
    const half = { date: '2026-12-29', texts: { en: { title: 'Only a title' } } }
    expect(parsePost('a', half).status).toBe('draft')
    expect(() => parsePost('a', { ...half, status: 'published' })).toThrow('EN: add the text')
    expect(() => parsePost('a', { date: '2026-12-29', status: 'published' })).toThrow('at least one language')
  })
  it('refuses bad addresses, dates, links, pictures and blocks', () => {
    for (const s of ['', 'new', 'A', 'a/b', 'a--b', 'привет']) expect(() => parsePost(s, post())).toThrow('address')
    expect(() => parsePost('a', { ...post(), date: '2026-02-31' })).toThrow('date')
    const body = (b: string) => () => parsePost('a', { ...post(), texts: { en: { title: 'T', body: b } } })
    expect(body('[x](javascript:alert)')).toThrow('link')
    expect(body('[x](//evil.example)')).toThrow('link')
    expect(body('![x](https://a.b/c.png)')).toThrow('picture')
    expect(body(':::lead-form')).toThrow('block')
  })
  it('survives the trip to the table', () => expect(fromItem(toItem(post()))).toEqual(post()))
})

suite('pages', () => {
  it('escapes HTML in every field', () => {
    const x = '<script>alert(1)</script>'
    expect(postHtml(post({ texts: { en: { title: x, description: x, body: x } } }), 'en')).not.toContain(x)
  })
  it('uses the first paragraph when there is no description', () =>
    expect(describe({ title: 'T', description: '', body: '## H\n\nFirst **one** and [a link](/x).' })).toBe('First one and a link.'))
  it('reads the address', () => {
    expect(parsePath('/blog/index.html')).toEqual({ lang: 'en', rest: '' })
    expect(parsePath('/uk/blog/a/index.html')).toEqual({ lang: 'uk', rest: 'a' })
    expect(parsePath('/blog')).toEqual({ lang: 'en', rest: '' })
    expect(parsePath('/blogger')).toBeNull()
  })
  it('shows published posts only', async () => {
    rows = [post(), post({ slug: 'secret', status: 'draft' })]
    const list = await get('/ru/blog/index.html')
    expect(list.body).toContain('/ru/blog/hello')
    expect(list.body).not.toContain('secret')
    expect((await get('/ru/blog/secret/index.html')).statusCode).toBe(404)
    expect((await get('/blog/sitemap.xml')).body).not.toContain('secret')
    expect((await get('/blog/nothing/index.html')).statusCode).toBe(404)
  })
  it('leads to the language the post has', async () => {
    rows = [post()]
    expect((await get('/blog/hello/index.html')).headers!.location).toBe('/ru/blog/hello')
    const page = await get('/ru/blog/hello/index.html')
    expect(page.statusCode).toBe(200)
    expect(page.body).toContain('hreflang="x-default" href="https://onlytools.click/ru/blog/hello"')
    expect((await get('/blog/index.html')).body).not.toContain('hello')
  })
})
