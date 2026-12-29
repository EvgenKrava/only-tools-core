import { useEffect, useState } from 'react'
import { api } from './auth'
import { LANGS, LOCALE, useT, type Lang } from './i18n'
import { Icon } from './icons'
import { BackHeader } from './parts'
import { Link, navigate } from './router'
import { PostEditor } from './PostEditor'

export type Status = 'draft' | 'published'
interface PostRow { slug: string; date: string; status: Status; app: string; langs: Lang[]; titles: Partial<Record<Lang, string>> }

/** Blog posts: the list, and the editor of one post at /admin/posts/<address> or /admin/posts/new. */
export function Posts({ id }: { id: string | null }) {
  return id ? <PostEditor key={id} slug={id === 'new' ? null : id} /> : <PostList />
}

function PostList() {
  const { t, lang } = useT()
  const [posts, setPosts] = useState<PostRow[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { api<{ posts: PostRow[] }>('/posts').then((d) => setPosts(d.posts)).catch((e) => setError((e as Error).message)) }, [])
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <>
      <BackHeader parent="/more" title={t('posts')}>
        <button className="ot-btn ot-btn--sm" onClick={() => navigate('/posts/new')}><Icon name="plus" />{t('postNew')}</button>
      </BackHeader>
      <div className="ot-content more">
        {error && <p className="err">{error}</p>}
        {!posts && !error && <p className="ot-text">{t('loading')}</p>}
        {posts?.length === 0 && <p className="ot-text">{t('noPosts')}</p>}
        {!!posts?.length && (
          <div className="tg-group">
            {posts.map((p) => (
              <Link key={p.slug} className="tg-row" to={`/posts/${p.slug}`}>
                <span className="tg-row__icon" data-app={p.app}><Icon name="post" /></span>
                <span className="tg-row__body">
                  <span className="tg-row__head"><b className="tg-row__title">{p.titles[lang] || LANGS.map((l) => p.titles[l.code]).find(Boolean) || p.slug}</b><Icon name="next" /></span>
                  <span className="inline">
                    <span className="ot-caption">{day(p.date)} · {LANGS.filter((l) => p.langs.includes(l.code)).map((l) => l.label).join(', ') || '—'}</span>
                    {p.status === 'draft' && <span className="ot-chip ot-chip--warn">{t('draft')}</span>}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
        <p className="tg-note">{t('postsHint')}</p>
      </div>
    </>
  )
}
