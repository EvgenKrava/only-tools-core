// FoodLog screenshots: the real web app and its in-memory dev API with a demo diary.
import { join } from 'node:path'
import { APPS, DESKTOP, LANGS, MOBILE, launch, open, save, serve } from './lib.mjs'

const ROOT = join(APPS, 'food-log')
const API = 'http://localhost:8797'
const ORIGIN = 'http://localhost:5182'
const TODAY = '2026-12-22'
const day = (back) => new Date(Date.parse(TODAY) - back * 86400000).toISOString().slice(0, 10)
const BARCODE = '4820000000208'

// key: [kcal, protein, fat, carbs] per 100 g
const FOODS = {
  oats: [102, 3.9, 2.6, 15.8], banana: [89, 1.1, 0.3, 22.8], coffee: [32, 1.6, 1.6, 2.4], bread: [213, 6.6, 1.2, 41], chicken: [165, 31, 3.6, 0],
  buckwheat: [313, 12.6, 3.3, 62], curd: [121, 17, 5, 1.8], salad: [48, 1.2, 3.4, 3.6], salmon: [184, 22, 10.5, 0], rice: [130, 2.7, 0.3, 28],
  beet: [43, 1.6, 0.2, 9.6], cabbage: [25, 1.3, 0.1, 5.8], potato: [77, 2, 0.1, 17.5], carrot: [41, 0.9, 0.2, 9.6], onion: [40, 1.1, 0.1, 9.3], beef: [187, 18.9, 12.4, 0],
}
const T = {
  en: {
    oats: 'Oatmeal with milk', banana: 'Banana', coffee: 'Coffee with milk', bread: 'Rye bread', chicken: 'Baked chicken breast', buckwheat: 'Buckwheat', curd: 'Cottage cheese 5%',
    salad: 'Vegetable salad', salmon: 'Baked salmon', rice: 'Boiled rice', beet: 'Beetroot', cabbage: 'White cabbage', potato: 'Potatoes', carrot: 'Carrots', onion: 'Onion', beef: 'Beef',
    borscht: 'Ukrainian borscht', brand: 'Khutorok', pack: ['BUCKWHEAT', 'GROATS', 'Khutorok · 800 g'], label: 'Buckwheat flakes “Morning”', maker: 'Demo Foods',
  },
  uk: {
    oats: 'Вівсянка на молоці', banana: 'Банан', coffee: 'Кава з молоком', bread: 'Хліб житній', chicken: 'Куряче філе запечене', buckwheat: 'Гречка ядриця', curd: 'Сир кисломолочний 5%',
    salad: 'Салат овочевий', salmon: 'Лосось запечений', rice: 'Рис відварений', beet: 'Буряк', cabbage: 'Капуста білокачанна', potato: 'Картопля', carrot: 'Морква', onion: 'Цибуля ріпчаста', beef: 'Яловичина',
    borscht: 'Борщ український', brand: 'Хуторок', pack: ['ГРЕЧКА', 'ЯДРИЦЯ', 'Хуторок · 800 г'], label: 'Гречані пластівці «Ранок»', maker: 'Демо-Продукт',
  },
  ru: {
    oats: 'Овсянка на молоке', banana: 'Банан', coffee: 'Кофе с молоком', bread: 'Хлеб ржаной', chicken: 'Куриное филе запечённое', buckwheat: 'Гречка ядрица', curd: 'Творог 5%',
    salad: 'Салат овощной', salmon: 'Лосось запечённый', rice: 'Рис отварной', beet: 'Свёкла', cabbage: 'Капуста белокочанная', potato: 'Картофель', carrot: 'Морковь', onion: 'Лук репчатый', beef: 'Говядина',
    borscht: 'Борщ украинский', brand: 'Хуторок', pack: ['ГРЕЧКА', 'ЯДРИЦА', 'Хуторок · 800 г'], label: 'Гречневые хлопья «Утро»', maker: 'Демо-Продукт',
  },
}

async function call(method, path, body) {
  const res = await fetch(`${API}/api${path}`, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`)
  return res.status === 204 ? null : res.json()
}

async function seed(t, lang) {
  await call('DELETE', '/me')
  const ids = {}
  for (const [key, [kcal, protein, fat, carbs]] of Object.entries(FOODS)) {
    const extra = key === 'buckwheat' ? { brand: t.brand, barcode: BARCODE } : {}
    ids[key] = (await call('POST', '/products', { name: t[key], ...extra, per100g: { kcal, protein, fat, carbs }, publish: false })).id
  }
  const ingredients = [['beet', 300], ['cabbage', 400], ['potato', 400], ['carrot', 150], ['onion', 100], ['beef', 400]].map(([k, grams]) => ({ productId: ids[k], grams }))
  const dish = await call('POST', '/dishes', { name: t.borscht, ingredients, cookedWeightG: 3200, publish: false })
  for (const [back, kg] of [[36, 75.6], [26, 75], [16, 74.7], [9, 74.4], [2, 74.1]]) await call('PUT', `/weight/${day(back)}`, { kg })
  await call('PUT', '/profile', { sex: 'male', birthYear: 1992, heightCm: 178, activity: 'light', goal: 'lose', locale: lang, targetsManual: true, targets: { kcal: 2050, protein: 120, fat: 68, carbs: 235 } })
  const eat = async (back, meal, key, grams) => {
    await call('POST', `/diary/${day(back)}/entries`, { meal, grams, item: key === 'borscht' ? { type: 'dish', id: dish.id } : { type: 'product', id: ids[key] } })
    await new Promise((r) => setTimeout(r, 2)) // the diary sorts by creation time
  }
  for (const [back, k] of [[6, 0.94], [5, 1.05], [4, 0.88], [3, 0.98], [2, 1.12], [1, 0.92]]) {
    for (const [meal, key, g] of [['breakfast', 'oats', 300], ['lunch', 'buckwheat', 130], ['lunch', 'chicken', 200], ['dinner', 'salmon', 180], ['dinner', 'rice', 220], ['snack', 'curd', 200], ['snack', 'banana', 120]]) await eat(back, meal, key, Math.round(g * k))
  }
  for (const [meal, key, g] of [['dinner', 'salmon', 150], ['dinner', 'salad', 200], ['dinner', 'rice', 150], ['breakfast', 'oats', 250], ['breakfast', 'banana', 120], ['breakfast', 'coffee', 200], ['lunch', 'borscht', 350], ['lunch', 'bread', 60], ['lunch', 'chicken', 120]]) await eat(0, meal, key, g)
  return dish.id
}

/** Replaces the camera with a drawn pack of buckwheat (runs in the page). */
function fakeCamera([lines, code]) {
  const c = Object.assign(document.createElement('canvas'), { width: 780, height: 1328 })
  const g = c.getContext('2d')
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
  const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
  const flip = (s) => [...s].map((b) => (b === '1' ? '0' : '1')).join('')
  const digits = [...code].map(Number)
  const left = digits.slice(1, 7).map((d, i) => (PARITY[digits[0]][i] === 'L' ? L[d] : [...flip(L[d])].reverse().join(''))).join('')
  const bars = `101${left}01010${digits.slice(7).map((d) => flip(L[d])).join('')}101`
  const draw = () => {
    g.fillStyle = '#cdb893'; g.fillRect(0, 0, 780, 1328)
    g.fillStyle = '#eef0c8'; g.beginPath(); g.roundRect(65, 165, 650, 1050, 40); g.fill()
    g.fillStyle = '#7a3b10'; g.font = '800 80px Nunito, Arial'; g.fillText(lines[0], 120, 300); g.fillText(lines[1], 120, 390)
    g.fillStyle = '#3a2a1a'; g.font = '600 42px Nunito, Arial'; g.fillText(lines[2], 120, 455)
    g.fillStyle = '#fff'; g.fillRect(145, 565, 490, 215)
    g.fillStyle = '#000';
    [...bars].forEach((b, i) => { if (b === '1') g.fillRect(200 + i * 4, 590, 4, 140) })
    g.font = '600 30px monospace'; g.fillText(`${code[0]} ${code.slice(1, 7)} ${code.slice(7)}`, 235, 765)
    requestAnimationFrame(draw)
  }
  document.fonts.ready.then(draw)
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(10)
}

const stopApi = await serve('node', ['apps/api/src/dev-server.ts'], { cwd: ROOT, url: API, env: { PORT: '8797' } })
const stopWeb = await serve('npx', ['vite', '--port', '5182', '--strictPort'], {
  cwd: join(ROOT, 'apps/web'), url: ORIGIN,
  env: { VITE_FAKE_AUTH: '1', API_PROXY: API, VITE_COGNITO_AUTHORITY: 'https://auth.example.com', VITE_COGNITO_CLIENT_ID: 'demo', VITE_COGNITO_DOMAIN: 'https://auth.example.com' },
})
const browser = await launch()
try {
  for (const lang of LANGS) {
    const t = T[lang]
    const dish = await seed(t, lang)
    let page = await open(browser, lang, MOBILE)
    // The barcode decoder is never loaded, so the camera view stays open for its shot.
    await page.route(/\.wasm/, (r) => r.abort())
    await page.addInitScript(fakeCamera, [t.pack, BARCODE])
    await page.route('**/api/scans', (r) => r.fulfill({ json: { draft: { name: t.label, brand: t.maker, per100g: { kcal: 348, protein: 12.6, fat: 2.6, carbs: 68 } }, warnings: [] } }))

    await page.goto(ORIGIN)
    await page.getByText(t.oats).waitFor()
    await save(page, 'foodlog', lang, 'diary-mobile')

    await page.goto(`${ORIGIN}/add`)
    await page.getByText(t.salmon).first().waitFor()
    await page.locator('button:has(.lucide-scan-barcode)').click()
    await page.locator('video').waitFor()
    await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0)
    await save(page, 'foodlog', lang, 'barcode-mobile')
    await page.locator('button:has(.lucide-x)').last().click()
    await page.getByText(t.buckwheat).first().click()
    await page.locator('.ot-card--accent').waitFor()
    await save(page, 'foodlog', lang, 'barcode-found-mobile')

    await page.goto(`${ORIGIN}/products/new`)
    await page.locator('input[type=file]').first().setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: await page.screenshot() })
    await page.waitForFunction((n) => [...document.querySelectorAll('input')].some((i) => i.value === n), t.label)
    await save(page, 'foodlog', lang, 'label-scan-mobile')

    await page.goto(`${ORIGIN}/dishes/${dish}`)
    await page.getByText(t.beet).waitFor()
    await page.getByText(t.beet).evaluate((el) => {
      const list = el.closest('section')
      list.style.scrollMarginTop = '72px' // below the sticky header
      list.scrollIntoView({ behavior: 'instant' })
    })
    await save(page, 'foodlog', lang, 'dish-mobile')

    await page.goto(`${ORIGIN}/stats`)
    await page.locator('.ot-bars').waitFor()
    await page.waitForTimeout(400)
    await save(page, 'foodlog', lang, 'stats-mobile')
    await page.context().close()

    page = await open(browser, lang, DESKTOP)
    await page.goto(ORIGIN)
    await page.getByText(t.oats).waitFor()
    await save(page, 'foodlog', lang, 'diary-desktop', { og: true })
    await page.context().close()
  }
} finally {
  await browser.close()
  stopWeb()
  stopApi()
}
