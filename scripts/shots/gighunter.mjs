// GigHunter screenshots: the real web app on a mocked API with demo jobs, plus the bot's message in a
// drawn Telegram chat. The message text comes from the app's own formatter, so its fixed labels
// ("Why", "Open job") stay English in every language, as in the real bot.
import { join } from 'node:path'
import { APPS, DESKTOP, LANGS, MOBILE, NOW, fakeJwt, launch, open, save, serve } from './lib.mjs'

const ROOT = join(APPS, 'gig-hunter')
const PORT = 5183
const ORIGIN = `http://localhost:${PORT}`
const AUTHORITY = 'https://auth.example.com'
const ago = (min) => new Date(NOW - min * 60000).toISOString()

const T = {
  en: {
    today: 'Today', bot: 'bot',
    jobs: [
      ['Telegram bot for restaurant table booking', 'Exact match: Telegram bots on Node.js with TypeScript, clear scope, realistic budget for ~12 hours.', ['Admin panel scope not detailed'], 'We need a Telegram bot where guests book a table: date, time, party size. The manager confirms in a separate chat.'],
      ['Finish the React admin of an online shop', 'React + TypeScript, clear scope, the API is documented.', ['Unknown state of the code'], 'Three screens are left: orders, products and discounts. The API is ready.'],
      ['Price parser for 3 supplier sites', 'Small closed task, Node.js fits well.', ['Sites may block frequent requests'], 'Collect prices once a day into a Google Sheet.'],
    ],
    actions: [['Draft proposal', 'Draft a proposal for this job in my voice. Keep it under 150 words and end with a clear next step.'], ['Estimate effort', 'x'], ['Questions for the client', 'x']],
    reply: `Hi! I build Telegram bots on Node.js and TypeScript, and a table-booking flow is a great fit for one.

Here's how I'd do it:

- **Guest flow:** pick a date, time and party size with inline buttons, then get a confirmation message.
- **Manager chat:** every booking lands there with Confirm / Decline buttons.
- **Admin panel:** opening hours, table count and blocked dates.

I'd deliver a working bot in about 5 days and the admin panel 2 days later.

Could you share how many tables you have? Then I'll send a fixed quote today.`,
  },
  uk: {
    today: 'Сьогодні', bot: 'бот',
    jobs: [
      ['Telegram-бот для бронювання столиків у ресторані', 'Точний збіг: Telegram-боти на Node.js з TypeScript, зрозумілий обсяг, реалістичний бюджет на ~12 годин.', ['Обсяг адмінки не описаний'], 'Потрібен бот, у якому гості бронюють столик: дата, час, кількість людей. Менеджер підтверджує в окремому чаті.'],
      ['Доопрацювати React-адмінку інтернет-магазину', 'React + TypeScript, зрозумілий обсяг, API задокументоване.', ['Невідомий стан коду'], 'Лишилося три екрани: замовлення, товари та знижки. API готове.'],
      ['Парсер цін з 3 сайтів постачальників', 'Невелике закрите завдання, Node.js добре підходить.', ['Сайти можуть блокувати часті запити'], 'Раз на день збирати ціни в Google Таблицю.'],
    ],
    actions: [['Чернетка відгуку', 'Напиши відгук на це замовлення від мого імені. До 150 слів, наприкінці чіткий наступний крок.'], ['Оцінити обсяг', 'x'], ['Питання клієнту', 'x']],
    reply: `Вітаю! Роблю Telegram-ботів на Node.js і TypeScript, і бронювання столиків чудово лягає в такий формат.

Як я це зроблю:

- **Для гостя:** вибір дати, часу й кількості людей кнопками, потім підтвердження.
- **Чат менеджера:** кожне бронювання приходить туди з кнопками «Підтвердити» і «Відхилити».
- **Адмінка:** години роботи, кількість столиків і закриті дати.

Робочий бот буде за 5 днів, адмінка ще за 2 дні.

Підкажіть, скільки у вас столиків? Тоді сьогодні надішлю фіксовану ціну.`,
  },
  ru: {
    today: 'Сегодня', bot: 'бот',
    jobs: [
      ['Telegram-бот для бронирования столиков в ресторане', 'Точное совпадение: Telegram-боты на Node.js с TypeScript, понятный объём, реалистичный бюджет на ~12 часов.', ['Объём админки не описан'], 'Нужен бот, в котором гости бронируют столик: дата, время, количество людей. Менеджер подтверждает в отдельном чате.'],
      ['Доработать React-админку интернет-магазина', 'React + TypeScript, понятный объём, API задокументирован.', ['Неизвестное состояние кода'], 'Осталось три экрана: заказы, товары и скидки. API готов.'],
      ['Парсер цен с 3 сайтов поставщиков', 'Небольшая закрытая задача, Node.js хорошо подходит.', ['Сайты могут блокировать частые запросы'], 'Раз в день собирать цены в Google Таблицу.'],
    ],
    actions: [['Черновик отклика', 'Напиши отклик на этот заказ от моего имени. До 150 слов, в конце чёткий следующий шаг.'], ['Оценить объём', 'x'], ['Вопросы клиенту', 'x']],
    reply: `Здравствуйте! Делаю Telegram-ботов на Node.js и TypeScript, и бронирование столиков отлично ложится в такой формат.

Как я это сделаю:

- **Для гостя:** выбор даты, времени и количества людей кнопками, потом подтверждение.
- **Чат менеджера:** каждая бронь приходит туда с кнопками «Подтвердить» и «Отклонить».
- **Админка:** часы работы, количество столиков и закрытые даты.

Рабочий бот будет за 5 дней, админка ещё за 2 дня.

Подскажите, сколько у вас столиков? Тогда сегодня пришлю фиксированную цену.`,
  },
}

const META = [
  { platform: 'freelancer', score: 91, hours: 12, min: 59, budget: { min: 300, max: 600, currency: 'USD', type: 'fixed' }, skills: ['Node.js', 'TypeScript', 'Telegram API'] },
  { platform: 'freelancehunt', score: 86, hours: 10, min: 223, budget: { min: 8000, max: 15000, currency: 'UAH', type: 'fixed', rateToUsd: 0.024 }, skills: ['React', 'TypeScript'] },
  { platform: 'freelancer', score: 78, hours: 6, min: 410, budget: { min: 100, max: 200, currency: 'USD', type: 'fixed' }, skills: ['Node.js'] },
]
const matchesOf = (t) => t.jobs.map(([title, reasoning, risks, description], i) => {
  const m = META[i]
  return {
    job: { platform: m.platform, externalId: String(1001 + i), url: `https://example.com/${i}`, title, description, budget: m.budget, skills: m.skills, postedAt: ago(m.min + 15), client: { country: 'Ukraine', rating: 4.9, reviews: 37, paymentVerified: true } },
    status: 'notified', score: { score: m.score, reasoning, estimatedHours: m.hours, risks }, verdict: 'strong', createdAt: ago(m.min), scoredAt: ago(m.min), notifiedAt: ago(m.min), ttl: 0,
  }
})

function api(t, core) {
  const matches = matchesOf(t)
  const usage = { inputTokens: 0, outputTokens: 0 }
  const overrides = { quickActions: t.actions.map(([label, text]) => ({ label, text })) }
  const chat = { messages: [{ role: 'user', content: t.actions[0][1], at: ago(20) }, { role: 'assistant', content: t.reply, at: ago(19) }], usage, createdAt: ago(20), updatedAt: ago(19), ttl: 0 }
  const settings = {
    ...core.defaultSettings(ago(9000)), active: true, lastPolledAt: ago(23),
    telegram: { tokenSet: true, tokenHint: '…demo', botUsername: 'my_gig_radar_bot', chatId: '1', chatTitle: 'Demo' }, anthropic: { keySet: true, keyHint: '…demo' },
  }
  const run = { startedAt: ago(23), finishedAt: ago(22), trigger: 'schedule', perPlatform: { freelancer: { fetched: 40, new: 9, filtered: 5, scored: 4, notified: 1 } }, usage, errors: [], ttl: 0 }
  return (path) => {
    if (path === '/matches') return { items: matches }
    if (path.startsWith('/matches/')) return { match: matches.find((m) => path.endsWith(m.job.externalId)), chat }
    if (path === '/runs') return [run]
    if (path === '/settings') return settings
    if (path === '/prompts') return { defaults: { scoring: core.DEFAULT_SCORING_PROMPT, chat: core.DEFAULT_CHAT_PROMPT, quickActions: overrides.quickActions }, overrides, placeholders: [] }
    if (path === '/profile') return null
    throw new Error(`no mock for ${path}`)
  }
}

function telegramHtml(t, format) {
  const [first, second] = matchesOf(t)
  const bubble = (m, time) => `<div class="b">${format(m, 'https://gighunter.onlytools.click').text.replace(/\n/g, '<br>')}<i>${time}</i></div>`
  const keys = format(first, '').replyMarkup.inline_keyboard[0].map((k) => `<span>${k.text}</span>`).join('')
  return `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; height: 664px; overflow: hidden; font: 16px/1.4 Roboto, "Helvetica Neue", Arial, sans-serif; color: #000; background: linear-gradient(160deg, #d5dfb4, #a9c8a4 60%, #8fb89b); }
    header { display: flex; gap: 12px; align-items: center; height: 68px; padding: 0 16px; background: #f7f7f7; border-bottom: 1px solid #ddd; }
    header u { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: #4f46e5; color: #fff; font-weight: 700; text-decoration: none; }
    header small { display: block; color: #8a8a8e; font-size: 13px; }
    .d { width: max-content; margin: 12px auto 8px; padding: 3px 12px; border-radius: 12px; background: #7d9b77aa; color: #fff; font-size: 13px; font-weight: 600; }
    .b { position: relative; width: 316px; margin: 0 10px 8px; padding: 8px 12px 10px; border-radius: 14px 14px 14px 4px; background: #fff; }
    .b a { color: #2678b6; text-decoration: none; } .b i { float: right; margin-top: 4px; color: #a0a0a5; font: 12px Arial; }
    .k { display: flex; gap: 4px; width: 340px; margin: -2px 10px; } .k span { flex: 1; padding: 9px 0; border-radius: 8px; background: #6c8a6acc; color: #fff; font-size: 15px; font-weight: 600; text-align: center; }
  </style><header><u>GH</u><div><b>My Gig Radar</b><small>${t.bot}</small></div></header><div class="d">${t.today}</div>
  ${bubble(second, '10:37')}${bubble(first, '13:21')}<div class="k">${keys}</div>`
}

const stop = await serve('npx', ['vite', '--port', String(PORT), '--strictPort'], {
  cwd: join(ROOT, 'apps/web'), url: ORIGIN,
  env: { VITE_API_URL: `${ORIGIN}/__api`, VITE_COGNITO_AUTHORITY: AUTHORITY, VITE_COGNITO_CLIENT_ID: 'demo', VITE_COGNITO_DOMAIN: AUTHORITY },
})
const browser = await launch()
try {
  // The app's own TypeScript, loaded through its dev server.
  const loader = await browser.newPage()
  await loader.goto(ORIGIN)
  await loader.waitForLoadState('networkidle') // Vite reloads the page once after bundling the dependencies
  const fromApp = (path, names) => loader.evaluate(async ([p, ns]) => {
    const m = await import(p)
    return Object.fromEntries(ns.map((n) => [n, typeof m[n] === 'function' ? m[n](new Date(0).toISOString()) : m[n]]))
  }, [`/@fs${ROOT}/packages/core/src/${path}`, names])
  const { defaultSettings } = await fromApp('schema/index.ts', ['defaultSettings'])
  const core = { ...(await fromApp('prompts/defaults.ts', ['DEFAULT_SCORING_PROMPT', 'DEFAULT_CHAT_PROMPT'])), defaultSettings: () => defaultSettings }

  const profile = { sub: 'demo', email: 'demo@example.com', 'cognito:groups': ['gighunter-user'], iat: NOW / 1000 - 60, exp: NOW / 1000 + 86400 }
  const user = JSON.stringify({ id_token: fakeJwt(profile), access_token: 'x', token_type: 'Bearer', scope: 'openid email profile', profile, expires_at: NOW / 1000 + 86400 })
  for (const lang of LANGS) {
    const t = T[lang]
    const answer = api(t, core)
    const start = async (view) => {
      const page = await open(browser, lang, view)
      await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`oidc.user:${AUTHORITY}:demo`, user])
      await page.route('**/__api/**', (r) => r.fulfill({ json: answer(new URL(r.request().url()).pathname.replace('/__api', '')) }))
      return page
    }
    let page = await start(MOBILE)
    await page.goto(`${ORIGIN}/jobs?status=notified`)
    await page.getByText(t.jobs[0][0]).waitFor()
    await save(page, 'gighunter', lang, 'jobs-mobile')

    await page.goto(`${ORIGIN}/jobs/freelancer/1001`)
    const reply = page.locator('.md').last()
    await reply.waitFor()
    await page.waitForTimeout(300)
    await reply.evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 150, behavior: 'instant' }))
    await save(page, 'gighunter', lang, 'chat-mobile')

    await page.goto(`${ORIGIN}/settings`)
    const range = page.locator('input[type=range]').last()
    await range.waitFor()
    await range.evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 150, behavior: 'instant' }))
    await save(page, 'gighunter', lang, 'settings-mobile')

    const telegram = matchesOf(t)
    await loader.evaluate(async (p) => { window.Buffer = { byteLength: (s) => new TextEncoder().encode(s).length }; window.fmt = (await import(p)).formatMatchMessage }, `/@fs${ROOT}/packages/core/src/notifier/format.ts`)
    const made = await loader.evaluate((ms) => ms.map((m) => window.fmt(m, 'https://gighunter.onlytools.click')), telegram)
    await page.setContent(telegramHtml(t, (m) => made[telegram.findIndex((x) => x.job.externalId === m.job.externalId)]))
    await save(page, 'gighunter', lang, 'telegram-mobile')
    await page.context().close()

    page = await start(DESKTOP)
    await page.goto(`${ORIGIN}/jobs/freelancer/1001`)
    await page.locator('.md').last().waitFor()
    await save(page, 'gighunter', lang, 'chat-desktop', { og: true })
    await page.context().close()
  }
} finally {
  await browser.close()
  stop()
}
