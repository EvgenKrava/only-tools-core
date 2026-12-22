// Shared helpers for the landing screenshots (see README.md in this folder).
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')

export const LANGS = (process.env.SHOT_LANGS ?? 'en,uk,ru').split(',')
export const CORE = join(dirname(fileURLToPath(import.meta.url)), '../..')
/** The app repos sit next to only-tools-core. */
export const APPS = process.env.APPS_DIR ?? join(CORE, '..')
export const MOBILE = { width: 390, height: 664, scale: 2 }
export const DESKTOP = { width: 1280, height: 800, scale: 1.25 }
/** Every shot is taken at this moment, so dates and "in 11 days" stay the same between runs. */
export const NOW = new Date('2026-12-22T14:20:00+02:00')
export const BROWSER_LANG = { en: 'en-GB', uk: 'uk-UA', ru: 'ru-RU' }

export async function serve(cmd, args, { cwd, env, url }) {
  const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  let log = ''
  p.stdout.on('data', (d) => { log += d })
  p.stderr.on('data', (d) => { log += d })
  for (let i = 0; i < 80; i++) {
    if (await fetch(url).then(() => true, () => false)) return () => process.kill(-p.pid)
    if (p.exitCode !== null) break
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`${cmd} ${args.join(' ')} did not start\n${log}`)
}

const jwtPart = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
/** An unsigned token: the apps only read its payload, the API is mocked. */
export const fakeJwt = (payload) => `${jwtPart({ alg: 'none' })}.${jwtPart(payload)}.x`

export const launch = (args = []) => chromium.launch({ args })

/** A page in `lang` at the fixed time, as a phone or a laptop. */
export async function open(browser, lang, view, { dark = false, ...opts } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: view.width, height: view.height }, deviceScaleFactor: view.scale, locale: BROWSER_LANG[lang],
    timezoneId: 'Europe/Kyiv', colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce', serviceWorkers: 'block',
    ...(view === MOBILE ? { isMobile: true, hasTouch: true } : {}), ...opts,
  })
  const page = await ctx.newPage()
  await page.clock.setFixedTime(NOW)
  page.on('pageerror', (e) => console.error(`[${lang}]`, e.message))
  return page
}

/** Saves the current screen as /shots/<app>/<lang>/<name>.webp; a "-desktop" one can also become og.jpg. */
export async function save(page, app, lang, name, { og = false } = {}) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  const dir = join(CORE, 'apps/landing/public/shots', app, lang)
  mkdirSync(dir, { recursive: true })
  const png = join(dir, `${name}.png`)
  await page.screenshot({ path: png, caret: 'hide' })
  execFileSync('convert', [png, '-quality', '84', join(dir, `${name}.webp`)])
  if (og) execFileSync('convert', [png, '-resize', '1200x', '-gravity', 'north', '-crop', '1200x630+0+0', '+repage', '-quality', '85', join(dir, 'og.jpg')])
  rmSync(png)
  console.log(`${app}/${lang}/${name}`)
}
