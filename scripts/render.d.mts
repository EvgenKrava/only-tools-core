export type Lang = 'en' | 'uk' | 'ru'
export const SITE: string
export const LANGS: Lang[]
export const PREFIX: Record<Lang, string>
export interface Meta { title: string; description: string; app?: string; kind?: string; date?: string; image?: string; service?: string }
export function sitemapUrls(path: string, alternates: Lang[], lastmod: string): string[]
export function sitemapXml(urls: string[]): string
export function createRenderer(o: { email: string; shot?: (src: string, lang: Lang) => string }): {
  render(md: string, lang: Lang): string
  page(o: { lang: Lang; path: string; meta: Meta; body?: string; html?: string; alternates: Lang[] }): string
  blogPage(lang: Lang, posts: { path: string; title: string; description: string; date: string }[], alternates?: Lang[]): string
}
export function shotSrc(path: string, lang: Lang): string
