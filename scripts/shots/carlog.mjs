// CarLog screenshots: the real web app on a mocked API with demo cars.
import { join } from 'node:path'
import { APPS, DESKTOP, LANGS, MOBILE, NOW, fakeJwt, launch, open, save, serve } from './lib.mjs'

const WEB = join(APPS, 'car-log/apps/web')
const PORT = 5181
const ORIGIN = `http://localhost:${PORT}`
const CLIENT = 'demo'
const OWNER = '00000000-0000-4000-8000-000000000001'
const id = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`
const AT = '2026-12-12T10:00:00.000Z'

const T = {
  en: {
    cars: ['Family RAV4', 'Work Octavia', 'City Leaf'],
    service: 'Service 8: oil and filters', notes: 'Garage on Main Street. Next service in 10,000 km.',
    works: [['Engine oil change', 'Toyota 0W-20 oil, 4 l', 'Oil filter'], ['Air filter replacement', 'Air filter'], ['Cabin filter replacement', 'Carbon cabin filter'], ['Suspension check']],
    titles: ['Winter tires fitted', 'Front brake pads and discs', 'Service 7: oil and filter', 'Yearly inspection', 'Battery replacement'],
    reminders: ['Brake fluid change', 'Car insurance', 'Switch to summer tires', 'Timing belt check'],
    scan: ['Oil and filter change', 'Brake pads', [['Engine oil change (labor)', '5W-30 engine oil, 4 l'], ['Oil filter replacement', 'Oil filter'], ['Air filter replacement', 'Air filter'], ['Cabin filter replacement', 'Cabin filter']], [['Front pads replacement', 'Brake pads, set']]],
    invoice: ['INVOICE No. 1184', 'Engine oil change', 'Oil 0W-20, 4 l', 'Oil filter', 'Air filter', 'Cabin filter', 'TOTAL'],
  },
  uk: {
    cars: ['Сімейний RAV4', 'Робоча Октавія', 'Лиф для міста'],
    service: 'ТО-8: олива та фільтри', notes: 'СТО на Оболоні. Наступне ТО через 10 000 км.',
    works: [['Заміна моторної оливи', 'Олива Toyota 0W-20, 4 л', 'Фільтр масляний'], ['Заміна повітряного фільтра', 'Фільтр повітряний'], ['Заміна фільтра салону', 'Фільтр салону вугільний'], ['Діагностика ходової']],
    titles: ['Встановлення зимових шин', 'Передні колодки й диски', 'ТО-7: олива та фільтр', 'Щорічний огляд', 'Заміна акумулятора'],
    reminders: ['Заміна гальмівної рідини', 'Страховка ОСЦПВ', 'Шини на літні', 'Перевірка ременя ГРМ'],
    scan: ['Заміна оливи та фільтрів', 'Гальмівні колодки', [['Заміна моторної оливи (робота)', 'Олива моторна 5W-30, 4 л'], ['Заміна масляного фільтра', 'Фільтр масляний'], ['Заміна повітряного фільтра', 'Фільтр повітряний'], ['Заміна фільтра салону', 'Фільтр салону']], [['Заміна передніх колодок', 'Колодки гальмівні, комплект']]],
    invoice: ['НАРЯД-ЗАМОВЛЕННЯ № 1184', 'Заміна моторної оливи', 'Олива 0W-20, 4 л', 'Фільтр масляний', 'Фільтр повітряний', 'Фільтр салону', 'РАЗОМ'],
  },
  ru: {
    cars: ['Семейный RAV4', 'Рабочая Октавия', 'Лиф для города'],
    service: 'ТО-8: масло и фильтры', notes: 'СТО на Оболони. Следующее ТО через 10 000 км.',
    works: [['Замена моторного масла', 'Масло Toyota 0W-20, 4 л', 'Фильтр масляный'], ['Замена воздушного фильтра', 'Фильтр воздушный'], ['Замена салонного фильтра', 'Фильтр салона угольный'], ['Диагностика ходовой']],
    titles: ['Установка зимних шин', 'Передние колодки и диски', 'ТО-7: масло и фильтр', 'Ежегодный осмотр', 'Замена аккумулятора'],
    reminders: ['Замена тормозной жидкости', 'Автогражданка', 'Шины на летние', 'Проверка ремня ГРМ'],
    scan: ['Замена масла и фильтров', 'Тормозные колодки', [['Замена моторного масла (работа)', 'Масло моторное 5W-30, 4 л'], ['Замена масляного фильтра', 'Фильтр масляный'], ['Замена воздушного фильтра', 'Фильтр воздушный'], ['Замена салонного фильтра', 'Фильтр салона']], [['Замена передних колодок', 'Колодки тормозные, комплект']]],
    invoice: ['НАРЯД-ЗАКАЗ № 1184', 'Замена моторного масла', 'Масло 0W-20, 4 л', 'Фильтр масляный', 'Фильтр воздушный', 'Фильтр салона', 'ИТОГО'],
  },
}

const works = (list) => list.map(([description, ...parts]) => ({ description, parts: parts.map((name) => ({ name, quantity: 1 })) }))

function api(t, invoiceUrl) {
  const base = { ownerId: OWNER, createdAt: AT, updatedAt: AT }
  const cars = [
    { id: id(1), make: 'Toyota', model: 'RAV4', year: 2019, mileage: 87450, fuelType: 'hybrid', engineVolume: 2.5, nickname: t.cars[0] },
    { id: id(2), make: 'Skoda', model: 'Octavia', year: 2016, mileage: 164200, fuelType: 'diesel', engineVolume: 2, nickname: t.cars[1] },
    { id: id(3), make: 'Nissan', model: 'Leaf', year: 2020, mileage: 48900, fuelType: 'electric', nickname: t.cars[2] },
  ].map((c) => ({ ...base, mileageUpdatedAt: AT, shared: false, ...c }))
  const ev = (n, date, mileage, cost, category, title, extra = {}) =>
    ({ ...base, id: id(n), carId: id(1), date, mileage, cost, currency: 'UAH', category, title, works: [], ...extra })
  const events = [
    ev(11, '2026-12-12', 87450, 4070, 'oil_change', t.service, { notes: t.notes, works: works(t.works) }),
    ev(12, '2026-11-08', 85900, 1200, 'tires', t.titles[0]),
    ev(13, '2026-07-04', 81300, 6850, 'brakes', t.titles[1]),
    ev(14, '2026-05-21', 77450, 3650, 'oil_change', t.titles[2]),
    ev(15, '2026-04-02', 75800, 950, 'inspection', t.titles[3]),
    ev(16, '2026-01-17', 71200, 2400, 'repair', t.titles[4]),
  ]
  const rem = (n, car, title, category, dueDate, repeatMonths) =>
    ({ ...base, id: id(n), carId: id(car), title, category, dueDate, ...(repeatMonths ? { repeatMonths } : {}) })
  const reminders = {
    [id(1)]: [rem(21, 1, t.reminders[0], 'brakes', '2026-12-14', 24), rem(22, 1, t.reminders[1], 'other', '2027-01-02', 12), rem(23, 1, t.reminders[2], 'tires', '2027-04-10', 12)],
    [id(2)]: [rem(24, 2, t.reminders[3], 'inspection', '2027-01-12')],
    [id(3)]: [],
  }
  const scanned = [
    { date: '2026-12-12', mileage: 87450, cost: 2900, currency: 'UAH', category: 'oil_change', title: t.scan[0], works: works(t.scan[2]) },
    { date: '2026-12-12', mileage: 87450, cost: 1450, currency: 'UAH', category: 'brakes', title: t.scan[1], works: works(t.scan[3]) },
  ]
  // What the API shows a buyer by default: no VIN, plate, costs or notes.
  const { ownerId: _, nickname: __, ...own } = cars[0]
  const latest = events.filter((e, i) => events.findIndex((x) => x.category === e.category) === i)
  const publicCar = {
    ...own, events: events.map(({ notes, ...e }) => ({ ...e, cost: 0 })),
    summary: { recordCount: events.length, firstDate: events.at(-1).date, lastDate: events[0].date, spend: [], latest: latest.map(({ category, date, mileage }) => ({ category, date, mileage })) },
  }
  const upload = { url: `${ORIGIN}/__api/upload`, fields: {} }
  return (method, path) => {
    const m = path.match(/^\/cars\/([^/]+)(\/.*)?$/)
    if (path === '/me') return { email: 'demo@example.com' }
    if (path === '/email/subscription') return { available: false, enabled: false }
    if (path === '/cars') return cars
    if (path === `/public/cars/${id(1)}`) return publicCar
    if (path === '/import/scan/presign') return { key: 'scan', upload }
    if (path === '/import/scan') return { events: scanned }
    if (path === '/upload') return {}
    if (m && !m[2]) return cars.find((c) => c.id === m[1])
    if (m?.[2] === '/events') return m[1] === id(1) ? events : []
    if (m?.[2] === '/reminders') return reminders[m[1]]
    if (m?.[2].endsWith('/proofs')) {
      return m[2].includes(id(11)) ? [{ id: id(31), eventId: id(11), carId: id(1), ownerId: OWNER, contentType: 'image/png', size: 1000, createdAt: AT, url: invoiceUrl }] : []
    }
    if (m?.[2] === '/chat/sessions') return []
    throw new Error(`no mock for ${method} ${path}`)
  }
}

const claims = { sub: OWNER, email: 'demo@example.com', username: 'demo', 'cognito:groups': ['carlog-user'], iat: NOW / 1000 - 60, exp: NOW / 1000 + 86400 }
const PREFIX = `CognitoIdentityServiceProvider.${CLIENT}`
const session = {
  [`${PREFIX}.LastAuthUser`]: 'demo', [`${PREFIX}.demo.accessToken`]: fakeJwt({ ...claims, token_use: 'access' }),
  [`${PREFIX}.demo.idToken`]: fakeJwt({ ...claims, token_use: 'id' }), [`${PREFIX}.demo.refreshToken`]: 'x', [`${PREFIX}.demo.clockDrift`]: '0',
}

const invoiceHtml = ([head, ...rows]) => `<body style="margin:0;padding:26px;font:15px Arial;background:#fff;width:300px;box-sizing:border-box">
  <b style="font-size:17px">${head}</b><p>Toyota RAV4 · 12.12.2026</p><table style="width:100%;border-collapse:collapse">${rows.map((r, i) =>
    `<tr style="border-top:1px solid #999"><td style="padding:6px 0">${i === rows.length - 1 ? `<b>${r}</b>` : r}</td><td align="right">${[900, 1960, 380, 420, 410, 4070][i]}</td></tr>`).join('')}</table></body>`

const stop = await serve('npx', ['vite', '--port', String(PORT), '--strictPort'], {
  cwd: WEB, url: ORIGIN, env: {
    VITE_API_URL: `${ORIGIN}/__api`, VITE_COGNITO_AUTHORITY: 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_demo', VITE_COGNITO_CLIENT_ID: CLIENT,
    VITE_COGNITO_DOMAIN: 'https://auth.example.com', VITE_REDIRECT_URI: `${ORIGIN}/callback`, VITE_LOGOUT_URI: ORIGIN,
  },
})
const browser = await launch()
try {
  for (const lang of LANGS) {
    const t = T[lang]
    const paper = await browser.newPage({ viewport: { width: 300, height: 360 } })
    await paper.setContent(invoiceHtml(t.invoice))
    const invoice = await paper.screenshot()
    await paper.close()
    const answer = api(t, `${ORIGIN}/__api/invoice.png`)
    const start = async (view, opts) => {
      const page = await open(browser, lang, view, opts)
      await page.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v) }, session)
      await page.route('**/__api/**', (r) => {
        const path = new URL(r.request().url()).pathname.replace('/__api', '')
        return path === '/invoice.png' ? r.fulfill({ body: invoice, contentType: 'image/png' }) : r.fulfill({ json: answer(r.request().method(), path) })
      })
      return page
    }
    const car = `${ORIGIN}/cars/${id(1)}`
    const category = (page) => page.getByText('87', { exact: false }).first().waitFor()
    /** Scrolls so that the element sits just under the app bar. */
    const under = (loc, gap) => loc.evaluate((el, g) => window.scrollBy({ top: el.getBoundingClientRect().top - g, behavior: 'instant' }), gap)

    let page = await start(MOBILE)
    await page.goto(`${ORIGIN}/garage`)
    await page.getByText(t.cars[2]).waitFor()
    await save(page, 'carlog', lang, 'garage-mobile')

    await page.goto(`${car}?tab=history`)
    await page.getByText(t.service).first().waitFor()
    await save(page, 'carlog', lang, 'timeline-mobile')

    await page.getByText(t.service).first().click()
    await page.getByText(t.works[0][0]).first().waitFor()
    await under(page.getByText('2026', { exact: true }).first(), 110)
    await save(page, 'carlog', lang, 'event-mobile')

    await page.goto(`${car}?tab=reminders`)
    await page.getByText(t.reminders[0]).waitFor()
    await under(page.getByText(t.reminders[0]), 120)
    await save(page, 'carlog', lang, 'reminders-mobile')

    await page.goto(`${ORIGIN}/s/${id(1)}`)
    await page.getByText('RAV4').first().waitFor()
    await save(page, 'carlog', lang, 'buyer-mobile')
    await page.context().close()

    page = await start(MOBILE)
    await page.goto(car)
    await category(page)
    await page.locator('button:has([data-testid="AddIcon"]):visible').last().click()
    await page.locator('[data-testid="DocumentScannerIcon"]').first().click()
    await page.locator('input[type=file]').last().setInputFiles({ name: 'invoice.png', mimeType: 'image/png', buffer: invoice })
    await page.locator('.MuiDialog-root button.MuiButton-contained, .MuiDrawer-root button.MuiButton-contained').last().click()
    await page.getByText(t.scan[2][0][0]).waitFor()
    await save(page, 'carlog', lang, 'scan-mobile')
    await page.context().close()

    page = await start(MOBILE, { dark: true })
    await page.goto(car)
    await category(page)
    await save(page, 'carlog', lang, 'car-dark-mobile')
    await page.context().close()

    page = await start(DESKTOP)
    await page.goto(car)
    await category(page)
    await save(page, 'carlog', lang, 'car-desktop', { og: true })
    await page.context().close()
  }
} finally {
  await browser.close()
  stop()
}
