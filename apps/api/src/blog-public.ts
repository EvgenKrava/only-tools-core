// The public blog: /blog, /blog/<post> and their /uk and /ru versions, plus /blog/sitemap.xml. CloudFront sends these
// addresses here and keeps each answer for a minute, so a post appears on the site about a minute after publishing.
// Its own Lambda with its own role: it can only read the posts table.
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { LANGS, PREFIX, sitemapUrls, sitemapXml, type Lang } from '../../../scripts/render.mjs'
import { getPost, isSlug, langsOf, listHtml, listPosts, postHtml } from './posts'

const answer = (statusCode: number, body: string, headers: Record<string, string> = {}): APIGatewayProxyStructuredResultV2 => ({
  statusCode, body, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public,max-age=60', ...headers },
})
// CloudFront replaces it with the site's /404.html.
const notFound = () => answer(404, 'Not found')

/** "/uk/blog/a/index.html" → { lang: 'uk', rest: 'a' }; CloudFront adds the index.html (infra/main/web.tf). */
export function parsePath(rawPath: string): { lang: Lang; rest: string } | null {
  const m = rawPath.match(/^(?:\/(uk|ru))?\/blog(?:\/(.*))?$/)
  if (!m) return null
  return { lang: (m[1] as Lang | undefined) ?? 'en', rest: (m[2] ?? '').replace(/(^|\/)index\.html$/, '').replace(/\/$/, '') }
}

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> {
  try {
    const at = parsePath(event.rawPath)
    if (!at) return notFound()
    const { lang, rest } = at
    if (!rest || rest === 'sitemap.xml') {
      const posts = (await listPosts()).filter((p) => p.status === 'published')
      if (!rest) return answer(200, listHtml(posts, lang))
      if (lang !== 'en') return notFound()
      const newest = posts.map((p) => p.updatedAt).sort().at(-1) ?? new Date().toISOString()
      const urls = [...sitemapUrls('blog', LANGS, newest.slice(0, 10)), ...posts.flatMap((p) => sitemapUrls(`blog/${p.slug}`, langsOf(p), p.updatedAt.slice(0, 10)))]
      return answer(200, sitemapXml(urls), { 'content-type': 'application/xml; charset=utf-8' })
    }
    const post = isSlug(rest) ? await getPost(rest) : null
    if (post?.status !== 'published') return notFound()
    // A post may exist in one language only: any other version of its address leads there.
    if (!post.texts[lang]) return answer(302, '', { location: `${PREFIX[langsOf(post)[0]!]}/blog/${post.slug}` })
    return answer(200, postHtml(post, lang))
  } catch (e) {
    console.error(e)
    return answer(500, 'Something went wrong', { 'cache-control': 'no-store' })
  }
}
