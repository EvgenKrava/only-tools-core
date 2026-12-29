import { auth, type SessionUser } from './auth'
import { Icon } from './icons'
import { LangSwitch, useT } from './i18n'
import { Link } from './router'

/** Everything that is needed rarely, so the tab bar keeps only the daily sections. */
export function More({ me }: { me: SessionUser }) {
  const { t } = useT()
  const row = (icon: string, title: string, end: string) => (
    <>
      <span className="tg-row__icon"><Icon name={icon} /></span>
      <span className="tg-row__body"><span className="tg-row__head"><b className="tg-row__title">{title}</b><Icon name={end} /></span></span>
    </>
  )
  return (
    <>
      <header className="ot-header"><h1 className="ot-h2">{t('more')}</h1></header>
      <div className="ot-content more">
        <div className="tg-group">
          <div className="tg-row">
            <span className="tg-row__icon"><Icon name="globe" /></span>
            <span className="tg-row__body"><span className="tg-row__head"><b className="tg-row__title">{t('language')}</b><LangSwitch /></span></span>
          </div>
        </div>
        <div className="tg-group">
          <Link className="tg-row" to="/posts">{row('post', t('posts'), 'next')}</Link>
          <Link className="tg-row" to="/billing">{row('star', t('billing'), 'next')}</Link>
          <a className="tg-row" href="/">{row('home', t('openSite'), 'external')}</a>
        </div>
        <div className="tg-group">
          <button className="tg-row" onClick={async () => (await auth).signOut()}>
            <span className="tg-row__icon tg-row__icon--bad"><Icon name="exit" /></span>
            <span className="tg-row__body"><span className="tg-row__head"><b className="tg-row__title err">{t('signOut')}</b></span></span>
          </button>
        </div>
        <p className="tg-note">{t('signedInAs', { email: me.email })}</p>
      </div>
    </>
  )
}
