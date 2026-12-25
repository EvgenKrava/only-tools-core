// Counts visits on every Only Tools site: <script defer src="https://onlytools.click/hit.js"></script>
// Sends only "this page was opened" and "first time today in this browser". No id, no cookie, nothing about the visitor.
// Admins are not counted: the admin panel sets the ot_nocount cookie.
(() => {
  if (navigator.webdriver || /(?:^|;\s*)ot_nocount=1/.test(document.cookie) || !location.hostname.endsWith('onlytools.click')) return
  let first = true
  try {
    const day = new Date().toISOString().slice(0, 10)
    first = localStorage.getItem('ot_day') !== day
    localStorage.setItem('ot_day', day)
  } catch {}
  navigator.sendBeacon?.('https://onlytools.click/api/hit', first ? 'first' : 'again')
})()
