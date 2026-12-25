// Visits per site per day, for comparing projects. Every site loads /hit.js, which calls POST /api/hit
// (access-public.ts). Only two counters are kept: page opens and browsers seen that day. No address, no id.
import { UpdateItemCommand } from '@aws-sdk/client-dynamodb'
import { TABLE, ddb, queryAll, s } from './access'
import { HttpError } from './roles'

export interface Site { id: string; name: string; host: string; /** Named actions the site may count, see otEvent in hit.js. */ events?: string[] }

/** CarLog, FoodLog and MoneyLog are not here: they need an account, so people.ts already counts their people.
 *  A new site needs a line here and the hit.js tag on its pages. `id` is also its `Project` cost tag. */
export const SITES: Site[] = [
  { id: 'onlytools', name: 'Only Tools', host: 'onlytools.click' },
  { id: 'rayon', name: 'Тихий район', host: 'rayon.onlytools.click' },
  { id: 'taro', name: 'Полуночное таро', host: 'taro.onlytools.click', events: ['year-open', 'year-buy'] },
]

const DAY_MS = 86_400_000
const KEEP_DAYS = 400

export interface DayCount { site: string; day: string; opens: number; people: number }
export interface EventCount { site: string; day: string; name: string; n: number }
export interface SiteVisits extends Site {
  /** First day with a visit, null when the site has not been counted yet. */
  since: string | null
  /** Daily visitors added up: one browser counts once per day. */
  people7d: number
  peoplePrev7d: number
  people30d: number
  opens30d: number
  /** Browsers per day that did each named action, added up over 30 days. */
  events30d: Record<string, number>
}

/** The browser sets Origin itself, so a page on another domain cannot count as one of ours. */
export function siteOfOrigin(origin: string | undefined): Site | undefined {
  return SITES.find((x) => origin === `https://${x.host}`)
}

export async function saveHit(origin: string | undefined, raw: string, now = new Date()): Promise<void> {
  const site = siteOfOrigin(origin)
  if (!site) throw new HttpError(400, 'Unknown site')
  const day = now.toISOString().slice(0, 10)
  const ttl = { N: String(Math.floor(now.getTime() / 1000) + KEEP_DAYS * 86_400) }
  if (raw.startsWith('event:')) {
    const name = raw.slice(6)
    if (!site.events?.includes(name)) throw new HttpError(400, 'Unknown event')
    await ddb.send(new UpdateItemCommand({
      TableName: TABLE(), Key: { pk: s('HIT'), sk: s(`${day}#${site.id}#${name}`) },
      UpdateExpression: 'SET #ttl = :ttl ADD n :one', ExpressionAttributeNames: { '#ttl': 'ttl' },
      ExpressionAttributeValues: { ':one': { N: '1' }, ':ttl': ttl },
    }))
    return
  }
  await ddb.send(new UpdateItemCommand({
    TableName: TABLE(), Key: { pk: s('HIT'), sk: s(`${day}#${site.id}`) },
    UpdateExpression: 'SET #ttl = :ttl ADD opens :one, people :p', ExpressionAttributeNames: { '#ttl': 'ttl' },
    ExpressionAttributeValues: {
      ':one': { N: '1' }, ':p': { N: raw === 'first' ? '1' : '0' },
      ':ttl': ttl,
    },
  }))
}

export function sumVisits(counts: DayCount[], today: string, events: EventCount[] = []): SiteVisits[] {
  const age = (day: string) => Math.round((Date.parse(today) - Date.parse(day)) / DAY_MS)
  return SITES.map((site) => {
    const mine = counts.filter((c) => c.site === site.id)
    const sum = (key: 'opens' | 'people', from: number, to: number) =>
      mine.reduce((n, c) => (age(c.day) >= from && age(c.day) < to ? n + c[key] : n), 0)
    return {
      ...site, since: mine.map((c) => c.day).sort()[0] ?? null,
      people7d: sum('people', 0, 7), peoplePrev7d: sum('people', 7, 14), people30d: sum('people', 0, 30), opens30d: sum('opens', 0, 30),
      events30d: Object.fromEntries((site.events ?? []).map((name) => [name,
        events.reduce((n, e) => (e.site === site.id && e.name === name && age(e.day) >= 0 && age(e.day) < 30 ? n + e.n : n), 0)])),
    }
  })
}

export async function loadVisitsBySite(now = new Date()): Promise<SiteVisits[]> {
  const counts: DayCount[] = []
  const events: EventCount[] = []
  for (const i of await queryAll('HIT')) {
    const [day = '', site = '', name] = i.sk!.S!.split('#')
    if (name) events.push({ day, site, name, n: Number(i.n?.N ?? 0) })
    else counts.push({ day, site, opens: Number(i.opens?.N ?? 0), people: Number(i.people?.N ?? 0) })
  }
  return sumVisits(counts, now.toISOString().slice(0, 10), events)
}
