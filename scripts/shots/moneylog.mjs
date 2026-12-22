// MoneyLog screenshots: the real web app on a mocked API with a made-up month of spending.
import { join } from 'node:path'
import { APPS, DESKTOP, LANGS, MOBILE, launch, open, save, serve } from './lib.mjs'

const PORT = 5184
const ORIGIN = `http://localhost:${PORT}`
const MONTH = '2026-12'
const uah = (n) => Math.round(n * 100)

// Spent and limit per category, in hryvnias. Everything on the screens adds up from here.
const BUDGETS = [['groceries', 7940, 10000], ['cafes', 3260, 3500], ['shopping', 3200, 4500], ['car', 3150, 5000], ['home', 2480, 6000], ['transport', 1450, 3000]]
const SPENT = BUDGETS.reduce((s, [, spent]) => s + spent, 0)
const LIMIT = BUDGETS.reduce((s, [, , limit]) => s + limit, 0)
const INCOME = 68000

const T = {
  en: {
    shops: ['Supermarket', 'Coffee shop', 'Fuel station', 'Taxi', 'Bookshop', 'Farmers market', 'Pizzeria', 'Hardware store'],
    title: 'A calm week, except for cafes', summary: 'You spent 5,240 ₴ in a week, a little less than usual. Less went on groceries, more on cafes.',
    tips: [['Cafes are close to the limit', '3,260 ₴ of 3,500 ₴ is spent, and there are 11 days left in the month.'], ['Groceries are under control', 'This week is 12% below your usual one.']],
  },
  uk: {
    shops: ['Супермаркет', 'Кав’ярня', 'Заправка', 'Таксі', 'Книгарня', 'Ринок', 'Піцерія', 'Будмагазин'],
    title: 'Спокійний тиждень, крім кафе', summary: 'За тиждень витрачено 5 240 ₴, трохи менше, ніж зазвичай. На продукти пішло менше, на кафе більше.',
    tips: [['Кафе майже вичерпали ліміт', 'Витрачено 3 260 ₴ з 3 500 ₴, а до кінця місяця ще 11 днів.'], ['Продукти під контролем', 'Цього тижня на 12% менше, ніж зазвичай.']],
  },
  ru: {
    shops: ['Супермаркет', 'Кофейня', 'Заправка', 'Такси', 'Книжный магазин', 'Рынок', 'Пиццерия', 'Стройматериалы'],
    title: 'Спокойная неделя, кроме кафе', summary: 'За неделю потрачено 5 240 ₴, чуть меньше обычного. На продукты ушло меньше, на кафе больше.',
    tips: [['Кафе почти исчерпали лимит', 'Потрачено 3 260 ₴ из 3 500 ₴, а до конца месяца ещё 11 дней.'], ['Продукты под контролем', 'На этой неделе на 12% меньше обычного.']],
  },
}

function api(t, lang) {
  const budgets = BUDGETS.map(([category, spent, limit]) => ({ category, spent: uah(spent), limit: uah(limit) }))
  const tx = (n, day, time, shop, category, amount) => ({
    id: `demo-${n}`, accountId: 'black', source: 'mono', time: `2026-12-${day}T${time}:00+02:00`, description: t.shops[shop],
    amount: uah(-amount), currencyCode: 980, category, categoryByUser: false,
  })
  // The first days of the month, so that the bars at the top of the overview are all there.
  const DAYS = [2480, 640, 310, 1180, 1960, 890, 420, 530, 1650, 380, 760, 1420, 720.5, 610, 1240, 480, 820, 350]
  const KINDS = [[0, 'groceries'], [1, 'cafes'], [2, 'car'], [3, 'transport'], [4, 'shopping'], [5, 'groceries'], [6, 'cafes'], [7, 'home']]
  const early = DAYS.map((v, i) => tx(100 + i, String(i + 1).padStart(2, '0'), '12:00', ...KINDS[i % KINDS.length], v)).reverse()
  const items = [
    tx(1, 22, '13:05', 1, 'cafes', 95), tx(2, 22, '09:40', 3, 'transport', 142), tx(3, 21, '19:12', 0, 'groceries', 864.5), tx(4, 21, '18:30', 2, 'car', 1250),
    tx(5, 20, '15:48', 6, 'cafes', 480), tx(6, 20, '11:20', 5, 'groceries', 615), tx(7, 19, '17:02', 4, 'shopping', 390), tx(8, 19, '12:15', 7, 'home', 720),
    ...early,
  ]
  const change = (category, spent, average) => ({ category, spent: uah(spent), average: uah(average), changePct: Math.round((spent / average - 1) * 100) })
  const insight = {
    id: 'demo', kind: 'weekly', period: '2026-12-14', lang, createdAt: '2026-12-21T06:00:00.000Z', source: 'llm',
    text: { title: t.title, summary: t.summary, tips: t.tips.map(([title, text]) => ({ title, text })) },
    facts: {
      kind: 'weekly', from: '2026-12-14', to: '2026-12-20', operations: 31, spent: uah(5240), income: 0, average: uah(5460), changePct: -4, baseWeeks: 4,
      topCategories: [change('groceries', 1980, 2250), change('cafes', 1120, 860), change('car', 900, 950)], outliers: [], budgetMonth: MONTH, monthElapsedPct: 65,
      budgets: budgets.map((b) => ({ ...b, pct: Math.round((b.spent / b.limit) * 100) })),
    },
  }
  const card = (id, type, balance, pan) => ({ id, type, currencyCode: 980, balance: uah(balance), creditLimit: 0, maskedPan: [pan], selected: true })
  return {
    '/me': { email: 'demo@example.com', hasAccess: true, isAdmin: false, plan: 'free', limits: { cards: null, historyDays: null, budgetCategories: null, csvExport: true }, upgradeUrl: '', paymentsEnabled: false, pushPublicKey: null },
    '/mono': { connected: true, webhookActive: true, importStatus: 'done', lastSyncAt: '2026-12-22T11:05:00.000Z', accounts: [card('black', 'black', 12640.18, '000000******4821'), card('white', 'white', 34000, '000000******0377')] },
    '/overview': { month: MONTH, spent: uah(SPENT), income: uah(INCOME), budget: uah(LIMIT), topCategories: budgets.slice(0, 5).map(({ category, spent }) => ({ category, spent })), budgets },
    '/budgets': { month: MONTH, items: budgets },
    '/transactions': { items },
    '/rules': { items: [] },
    '/insights': { items: [insight] },
  }
}

// Runs next to the money-log repo; needs `pnpm install` there first.
const stop = await serve('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: join(APPS, 'money-log/apps/web'), url: ORIGIN, env: { VITE_FAKE_AUTH: '1' } })
const browser = await launch()
try {
  for (const lang of LANGS) {
    const answers = api(T[lang], lang)
    const start = async (view) => {
      const page = await open(browser, lang, view)
      await page.route(`${ORIGIN}/api/**`, (r) => {
        const path = new URL(r.request().url()).pathname.replace('/api', '')
        if (!(path in answers)) throw new Error(`no mock for ${path}`)
        return r.fulfill({ json: answers[path] })
      })
      return page
    }
    const page = await start(MOBILE)
    for (const [path, name] of [['/', 'overview-mobile'], ['/budget', 'budget-mobile'], ['/transactions', 'transactions-mobile'], ['/insights', 'insights-mobile']]) {
      await page.goto(ORIGIN + path)
      await page.locator('.ot-row').nth(2).waitFor()
      await save(page, 'moneylog', lang, name)
    }
    await page.context().close()

    const wide = await start(DESKTOP)
    await wide.goto(ORIGIN)
    await wide.locator('.ot-row').nth(2).waitFor()
    await save(wide, 'moneylog', lang, 'overview-desktop', { og: true })
    await wide.context().close()
  }
} finally {
  await browser.close()
  stop()
}
