// Counts visits on every Only Tools site: <script defer src="https://onlytools.click/hit.js"></script>
// Sends only "this page was opened" and "first time today in this browser". No id, no cookie, nothing about the visitor.
// otEvent('year-buy') counts a named action the same way, once a day per browser; names are listed in apps/api/src/visits.ts.
// Admins are not counted: the admin panel sets the ot_nocount cookie.
(() => {
  window.otEvent = () => {}
  if (navigator.webdriver || /(?:^|;\s*)ot_nocount=1/.test(document.cookie) || !location.hostname.endsWith('onlytools.click')) return
  const send = (what) => navigator.sendBeacon?.('https://onlytools.click/api/hit', what)
  const firstToday = (key) => {
    try {
      const day = new Date().toISOString().slice(0, 10)
      if (localStorage.getItem(key) === day) return false
      localStorage.setItem(key, day)
    } catch {}
    return true
  }
  send(firstToday('ot_day') ? 'first' : 'again')
  window.otEvent = (name) => { if (firstToday(`ot_day_${name}`)) send(`event:${name}`) }
})()
