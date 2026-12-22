import { currentUser } from '/auth.js'
import { LANGS, getLang, setLang, pickText } from '/i18n.js'

const CONTACT = 'oldfromkb@gmail.com'

const T = {
  en: {
    'meta.title': 'Request access | Only Tools',
    'nav.home': 'Home', 'nav.apps': 'Apps', 'nav.support': 'Support', 'nav.account': 'Account',
    title: 'Request access', text: 'These apps open gradually, by invite. Leave your email and we will write when yours is ready.',
    app: 'Which app?', email: 'Your email', emailHint: 'If you already have an Only Tools account, use its email.',
    note: 'What do you need it for? (optional)', send: 'Request access', sending: 'Sending…',
    legal: 'We use your email only to answer this request and delete it after 90 days. {link}', privacy: 'Privacy policy',
    'err.email': 'Check the email address.', 'err.limit': 'Too many requests today. Try tomorrow or write to {mail}.',
    'err.other': 'Could not send it. Try again or write to {mail}.',
    'done.title': 'Got it, thank you!', 'done.text': 'We will write to {email} when access to {app} is open. If you see nothing, check the spam folder.',
    'done.home': 'See the other apps', has: 'You already have access to {app}.', open: 'Open {app}',
  },
  uk: {
    'meta.title': 'Хочу доступ | Only Tools',
    'nav.home': 'Головна', 'nav.apps': 'Застосунки', 'nav.support': 'Підтримати', 'nav.account': 'Акаунт',
    title: 'Хочу доступ', text: 'Ці застосунки відкриваємо поступово, за запрошенням. Залиште email, і ми напишемо, коли все буде готово.',
    app: 'Який застосунок?', email: 'Ваш email', emailHint: 'Якщо вже маєте акаунт Only Tools, вкажіть його email.',
    note: 'Для чого він вам? (необов’язково)', send: 'Хочу доступ', sending: 'Надсилаємо…',
    legal: 'Email потрібен лише для відповіді на цю заявку, через 90 днів ми його видалимо. {link}', privacy: 'Політика конфіденційності',
    'err.email': 'Перевірте адресу email.', 'err.limit': 'Сьогодні забагато заявок. Спробуйте завтра або напишіть на {mail}.',
    'err.other': 'Не вдалося надіслати. Спробуйте ще раз або напишіть на {mail}.',
    'done.title': 'Дякуємо, заявку отримали!', 'done.text': 'Напишемо на {email}, коли відкриємо доступ до {app}. Якщо листа немає, перевірте спам.',
    'done.home': 'Інші застосунки', has: 'У вас уже є доступ до {app}.', open: 'Відкрити {app}',
  },
  ru: {
    'meta.title': 'Хочу доступ | Only Tools',
    'nav.home': 'Главная', 'nav.apps': 'Приложения', 'nav.support': 'Поддержать', 'nav.account': 'Аккаунт',
    title: 'Хочу доступ', text: 'Эти приложения открываем постепенно, по приглашению. Оставьте email, и мы напишем, когда всё будет готово.',
    app: 'Какое приложение?', email: 'Ваш email', emailHint: 'Если уже есть аккаунт Only Tools, укажите его email.',
    note: 'Для чего оно вам? (необязательно)', send: 'Хочу доступ', sending: 'Отправляем…',
    legal: 'Email нужен только для ответа на эту заявку, через 90 дней мы его удалим. {link}', privacy: 'Политика конфиденциальности',
    'err.email': 'Проверьте адрес email.', 'err.limit': 'Сегодня слишком много заявок. Попробуйте завтра или напишите на {mail}.',
    'err.other': 'Не удалось отправить. Попробуйте ещё раз или напишите на {mail}.',
    'done.title': 'Спасибо, заявка у нас!', 'done.text': 'Напишем на {email}, когда откроем доступ к {app}. Если письма нет, проверьте спам.',
    'done.home': 'Другие приложения', has: 'У вас уже есть доступ к {app}.', open: 'Открыть {app}',
  },
}

const $ = (id) => document.getElementById(id)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const params = new URLSearchParams(location.search)

// Links from the app pages say which language the visitor was reading.
const asked = params.get('lang')
if (LANGS.some((l) => l.code === asked)) setLang(asked)
let lang = getLang()
const t = (k, vars = {}) => (T[lang][k] ?? T.en[k]).replace(/\{(\w+)\}/g, (_, n) => vars[n] ?? '')

const [all, user] = await Promise.all([fetch('/apps.json').then((r) => r.json()), currentUser().catch(() => null)])
// MoneyLog first: it is the one being opened to more people.
const apps = all.filter((a) => a.status === 'invite').sort((a, b) => (b.id === 'moneylog') - (a.id === 'moneylog'))
let app = apps.find((a) => a.id === params.get('app')) ?? null
let error = ''
let sentTo = ''
let sending = false
if (user) $('email').value = user.email

function render() {
  document.documentElement.lang = lang
  document.title = t('meta.title')
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t) })
  const pre = { en: '', uk: '/uk', ru: '/ru' }[lang]
  document.querySelectorAll('.ot-nav__app').forEach((a) => { a.href = `${pre}/${a.dataset.id}` })
  $('lang').innerHTML = LANGS.map((l) =>
    `<button lang="${l.code}" title="${l.name}" aria-pressed="${l.code === lang}" data-lang="${l.code}">${l.label}</button>`).join('')
  if (app) $('scope').dataset.app = app.accent

  $('picks').innerHTML = apps.map((a) => `<label class="pick" data-app="${a.accent}">
    <input type="radio" name="app" value="${a.id}"${a === app ? ' checked' : ''}>
    <span class="ot-appicon"><svg class="ot-icon" aria-hidden="true"><use href="#i-${a.icon}"/></svg></span>
    <span><b>${esc(a.name)}</b><small>${esc(pickText(a.desc, lang))}</small></span></label>`).join('')

  const has = !!app && !!user?.groups.includes(`${app.id}-user`)
  $('has').hidden = !has
  $('fields').hidden = has
  if (has) $('has').innerHTML = `<p class="ot-text">${t('has', { app: esc(app.name) })}</p><a class="ot-btn" href="${esc(app.url)}">${t('open', { app: esc(app.name) })}</a>`

  const badEmail = error === 'err.email'
  $('email-field').classList.toggle('ot-field--error', badEmail)
  $('email-hint').textContent = t(badEmail ? 'err.email' : 'emailHint')
  $('err').hidden = !error || badEmail
  $('err').innerHTML = error ? t(error, { mail: `<a href="mailto:${CONTACT}">${CONTACT}</a>` }) : ''
  $('go').disabled = sending || !app
  $('go').textContent = t(sending ? 'sending' : 'send')
  $('legal').innerHTML = t('legal', { link: `<a href="${pre}/privacy">${t('privacy')}</a>` })

  $('form').hidden = !!sentTo
  $('done').hidden = !sentTo
  if (sentTo) $('done').innerHTML = `<svg class="ot-icon" aria-hidden="true"><use href="#i-check"/></svg>
    <h2 class="ot-h2">${t('done.title')}</h2>
    <p class="ot-text">${t('done.text', { email: `<b>${esc(sentTo)}</b>`, app: esc(app.name) })}</p>
    <a class="ot-btn ot-btn--outline" href="/#apps">${t('done.home')}</a>`
}

$('lang').addEventListener('click', (e) => {
  const code = e.target.closest('button')?.dataset.lang
  if (!code || code === lang) return
  lang = code
  setLang(code)
  render()
})

$('picks').addEventListener('change', (e) => {
  app = apps.find((a) => a.id === e.target.value)
  render()
  $('picks').querySelector('input:checked').focus()
})

$('form').addEventListener('submit', async (e) => {
  e.preventDefault()
  if (!app || sending) return
  const email = $('email').value.trim()
  if (!email || !$('email').checkValidity()) { error = 'err.email'; render(); $('email').focus(); return }
  error = ''; sending = true; render()
  try {
    const res = await fetch('/api/access', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: app.id, email, note: $('note').value, lang, website: $('website').value }),
    })
    if (res.ok) sentTo = email
    else error = { 400: 'err.email', 429: 'err.limit' }[res.status] ?? 'err.other'
  } catch { error = 'err.other' }
  sending = false
  render()
  if (sentTo) $('done').focus()
})

render()
