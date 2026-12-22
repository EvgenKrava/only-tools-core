// Three numbers per app: how many people came, how many started using it, how many came back a week later.
// The pre-token-generation trigger keeps one row per person per app: first and last day they opened it.
// "Started" is read once a day from the app's own table (row keys only, never contents) and remembered.
import { DeleteItemCommand, DynamoDBClient, QueryCommand, ScanCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb'
import { APP_INFO } from './apps'
import { listSubs } from './cognito'

const ddb = new DynamoDBClient({})
const DAY_MS = 86_400_000

export interface Visit { pk: string; app: string; sub: string; firstDay: string; lastDay: string; started: boolean }
export interface People {
  came: number
  started: number
  /** Opened the app again 7 or more days after the first visit. */
  returned: number
  /** People whose first visit was 7 or more days ago: the ones who could have returned. */
  couldReturn: number
}
export interface PeopleSnapshot { since: string | null; byApp: Record<string, People> }

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS)

export function countPeople(visits: Visit[], today: string): PeopleSnapshot {
  const byApp: PeopleSnapshot['byApp'] = {}
  for (const a of APP_INFO) if (a.started) byApp[a.id] = { came: 0, started: 0, returned: 0, couldReturn: 0 }
  let since: string | null = null
  for (const v of visits) {
    const p = byApp[v.app]
    if (!p) continue
    if (since === null || v.firstDay < since) since = v.firstDay
    p.came++
    if (v.started) p.started++
    if (daysBetween(v.firstDay, today) >= 7) p.couldReturn++
    if (daysBetween(v.firstDay, v.lastDay) >= 7) p.returned++
  }
  return { since, byApp }
}

/** CLIENT_APPS is JSON: { "<cognito client id>": "<app id>" }. */
const clientApps = (): Record<string, string> => JSON.parse(process.env.CLIENT_APPS ?? '{}')

/** Splits "visit#<client>#<sub>"; null when the client is not an app (e.g. the landing). */
export function parseVisitKey(pk: string, clients: Record<string, string>): { app: string; sub: string } | null {
  const [, client = '', sub = ''] = pk.split('#')
  const app = clients[client]
  return app && sub ? { app, sub } : null
}

async function loadVisits() {
  const clients = clientApps()
  const visits: Visit[] = []
  const strangers: string[] = []
  let start: Record<string, any> | undefined
  do {
    const out = await ddb.send(new ScanCommand({
      TableName: process.env.TABLE_NAME!, FilterExpression: 'begins_with(pk, :p)',
      ExpressionAttributeValues: { ':p': { S: 'visit#' } }, ExclusiveStartKey: start,
    }))
    for (const i of out.Items ?? []) {
      const pk = i.pk!.S!
      const key = parseVisitKey(pk, clients)
      if (!key) { strangers.push(pk); continue }
      visits.push({ pk, ...key, firstDay: i.firstDay!.S!, lastDay: i.lastDay!.S!, started: i.started?.BOOL ?? false })
    }
    start = out.LastEvaluatedKey
  } while (start)
  return { visits, strangers }
}

const remove = (pk: string) => ddb.send(new DeleteItemCommand({ TableName: process.env.TABLE_NAME!, Key: { pk: { S: pk } } }))

/** Has this person done the app's first real action? Reads key attributes only (IAM allows nothing else). */
async function hasStarted(v: Visit): Promise<boolean> {
  const { table, pk, sk, prefix, contains } = APP_INFO.find((a) => a.id === v.app)!.started!
  let start: Record<string, any> | undefined
  do {
    const out = await ddb.send(new QueryCommand({
      TableName: table, KeyConditionExpression: '#pk = :pk AND begins_with(#sk, :p)', Select: 'SPECIFIC_ATTRIBUTES', ProjectionExpression: '#sk',
      ExpressionAttributeNames: { '#pk': pk, '#sk': sk },
      ExpressionAttributeValues: { ':pk': { S: `USER#${v.sub}` }, ':p': { S: prefix } },
      Limit: contains ? undefined : 1, ExclusiveStartKey: start,
    }))
    if (out.Items?.some((i) => !contains || i[sk]!.S!.includes(contains))) return true
    start = contains ? out.LastEvaluatedKey : undefined
  } while (start)
  return false
}

/** The Assistant lives in Telegram, so opening its site says little. Its conversation row expires 24 h
 *  after the last message, which gives the day of that message. */
async function lastTelegramDay(v: Visit): Promise<string | null> {
  const { table } = APP_INFO.find((a) => a.id === v.app)!.started!
  const out = await ddb.send(new QueryCommand({
    TableName: table, KeyConditionExpression: '#pk = :pk AND #sk = :sk', Select: 'SPECIFIC_ATTRIBUTES', ProjectionExpression: '#ttl',
    ExpressionAttributeNames: { '#pk': 'pk', '#sk': 'sk', '#ttl': 'ttl' },
    ExpressionAttributeValues: { ':pk': { S: `USER#${v.sub}` }, ':sk': { S: 'HISTORY' } },
  }))
  const ttl = Number(out.Items?.[0]?.ttl?.N ?? 0)
  return ttl ? new Date((ttl - 86_400) * 1000).toISOString().slice(0, 10) : null
}

async function refreshVisit(v: Visit): Promise<void> {
  const before = { ...v }
  if (v.app === 'assistant') {
    const day = await lastTelegramDay(v)
    if (day) { v.started = true; if (day > v.lastDay) v.lastDay = day }
  } else if (!v.started) v.started = await hasStarted(v)
  if (v.started === before.started && v.lastDay === before.lastDay) return
  await ddb.send(new UpdateItemCommand({
    TableName: process.env.TABLE_NAME!, Key: { pk: { S: v.pk } },
    UpdateExpression: 'SET started = :s, lastDay = :l',
    // The row may have been deleted, or the person may have opened the site, since the scan.
    ConditionExpression: 'attribute_exists(pk) AND lastDay <= :l',
    ExpressionAttributeValues: { ':s': { BOOL: v.started }, ':l': { S: v.lastDay } },
  })).catch((e: Error) => { if (e.name !== 'ConditionalCheckFailedException') throw e })
}

export async function people(now: Date): Promise<PeopleSnapshot> {
  const [{ visits, strangers }, subs] = await Promise.all([loadVisits(), listSubs()])
  if (subs.size === 0) throw new Error('user pool listing came back empty') // never delete on a bad answer
  // Nothing about a person outlives their account.
  const alive = visits.filter((v) => subs.has(v.sub))
  const stale = [...strangers, ...visits.filter((v) => !subs.has(v.sub)).map((v) => v.pk)]
  await inBatches(stale, remove)
  // One unreadable app table must not hide the numbers of the others.
  await inBatches(alive, (v) => refreshVisit(v).catch((e: Error) => console.warn('visit check failed', v.app, e.name)))
  return countPeople(alive, now.toISOString().slice(0, 10))
}

async function inBatches<T>(items: T[], run: (item: T) => Promise<unknown>, size = 20) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(run))
}
