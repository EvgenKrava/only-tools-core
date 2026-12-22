// "Request access" for the invite-only apps. Anyone can send a request (access-public.ts); a platform
// admin approves or declines it in the admin panel (index.ts). Requests live 90 days, then DynamoDB
// deletes them; the per-app totals hold no personal data and stay.
import { createHash } from 'node:crypto'
import {
  DeleteItemCommand, DynamoDBClient, GetItemCommand, PutItemCommand, QueryCommand, UpdateItemCommand, type AttributeValue,
} from '@aws-sdk/client-dynamodb'
import { HttpError } from './roles'

export const INVITE_APPS = { gighunter: 'GigHunter', moneylog: 'MoneyLog', assistant: 'Assistant' } as const
export type InviteApp = keyof typeof INVITE_APPS
export const isInviteApp = (a: unknown): a is InviteApp => typeof a === 'string' && Object.hasOwn(INVITE_APPS, a)

export type Lang = 'en' | 'uk' | 'ru'
export interface NewRequest { app: InviteApp; email: string; note: string; lang: Lang }
export interface AccessRequest extends NewRequest { status: 'new' | 'approved'; createdAt: string; decidedAt?: string }

export const KEEP_DAYS = 90
export const LIMITS = { perIp: 10, perDay: 100, noticesPerDay: 20 }
const NOTE_MAX = 300
const DAY = 86_400

// Quotes, backslashes and angle brackets are refused: the email later goes into a Cognito filter string.
const EMAIL = /^[^\s@"'\\<>(),;:]+@[^\s@"'\\<>(),;:]+\.[^\s@"'\\<>(),;:]+$/

export function parseRequest(body: unknown): NewRequest {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  if (!isInviteApp(b.app)) throw new HttpError(400, 'Unknown app')
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''
  if (email.length > 254 || !EMAIL.test(email)) throw new HttpError(400, 'Enter a valid email.')
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, NOTE_MAX) : ''
  const lang = b.lang === 'uk' || b.lang === 'ru' ? b.lang : 'en'
  return { app: b.app, email, note, lang }
}

/** The visitor's address. CloudFront appends it to X-Forwarded-For, then API Gateway appends CloudFront's,
 *  so it is second from the end; anything before that is whatever the client sent. */
export function visitorIp(xff: string | undefined, sourceIp: string): string {
  const parts = (xff ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return parts.at(-2) ?? sourceIp
}

/** Counter key for one visitor and day. The address is only kept as a hash, and an IPv6 user owns a whole /64. */
export function ipKey(ip: string, day: string): string {
  const net = ip.includes(':') ? expandV6(ip).slice(0, 4).join(':') : ip
  return createHash('sha256').update(`${day}|${net}`).digest('hex').slice(0, 32)
}
function expandV6(ip: string): string[] {
  const [head = '', tail] = ip.toLowerCase().split('::')
  const h = head ? head.split(':') : []
  const t = tail ? tail.split(':') : []
  const groups = tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t]
  return groups.map((g) => g.replace(/^0+(?=.)/, ''))
}

// ---- storage: one table, pk = REQ | TOTAL | RATE ----
const ddb = new DynamoDBClient({})
const TABLE = () => process.env.ACCESS_TABLE!
const s = (v: string): AttributeValue => ({ S: v })
const reqKey = (app: string, email: string) => ({ pk: s('REQ'), sk: s(`${app}#${email}`) })
const isConditionFail = (e: unknown) => (e as { name?: string }).name === 'ConditionalCheckFailedException'

/** Adds one to a counter and returns the new value. */
export async function bump(pk: 'TOTAL' | 'RATE', sk: string, ttl?: number): Promise<number> {
  const out = await ddb.send(new UpdateItemCommand({
    TableName: TABLE(), Key: { pk: s(pk), sk: s(sk) }, ReturnValues: 'UPDATED_NEW',
    UpdateExpression: ttl ? 'ADD n :one SET #ttl = :ttl' : 'ADD n :one',
    ExpressionAttributeNames: ttl ? { '#ttl': 'ttl' } : undefined,
    ExpressionAttributeValues: { ':one': { N: '1' }, ...(ttl ? { ':ttl': { N: String(ttl) } } : {}) },
  }))
  return Number(out.Attributes?.n?.N ?? 0)
}

/** Saves a request; false when this email already asked for this app. */
export async function saveRequest(r: NewRequest, now = new Date()): Promise<boolean> {
  try {
    await ddb.send(new PutItemCommand({
      TableName: TABLE(), ConditionExpression: 'attribute_not_exists(pk)',
      Item: {
        ...reqKey(r.app, r.email), app: s(r.app), email: s(r.email), note: s(r.note), lang: s(r.lang), status: s('new'),
        createdAt: s(now.toISOString()), ttl: { N: String(Math.floor(now.getTime() / 1000) + KEEP_DAYS * DAY) },
      },
    }))
    return true
  } catch (e) {
    if (isConditionFail(e)) return false
    throw e
  }
}

const toRequest = (i: Record<string, AttributeValue>): AccessRequest => ({
  app: i.app!.S as InviteApp, email: i.email!.S!, note: i.note?.S ?? '', lang: (i.lang?.S ?? 'en') as Lang,
  status: i.status!.S as AccessRequest['status'], createdAt: i.createdAt!.S!, decidedAt: i.decidedAt?.S,
})

async function queryAll(pk: string) {
  const items: Record<string, AttributeValue>[] = []
  let start: Record<string, AttributeValue> | undefined
  do {
    const out = await ddb.send(new QueryCommand({
      TableName: TABLE(), KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': s(pk) }, ExclusiveStartKey: start,
    }))
    items.push(...(out.Items ?? []))
    start = out.LastEvaluatedKey
  } while (start)
  return items
}

/** Requests, newest first, and how many people ever asked for each app. */
export async function listRequests(): Promise<{ requests: AccessRequest[]; totals: Record<InviteApp, number> }> {
  const [reqs, totals] = await Promise.all([queryAll('REQ'), queryAll('TOTAL')])
  const count = (app: string) => Number(totals.find((t) => t.sk!.S === app)?.n?.N ?? 0)
  return {
    requests: reqs.map(toRequest).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    totals: { gighunter: count('gighunter'), moneylog: count('moneylog'), assistant: count('assistant') },
  }
}

export async function getRequest(app: string, email: string): Promise<AccessRequest> {
  const out = await ddb.send(new GetItemCommand({ TableName: TABLE(), Key: reqKey(app, email) }))
  if (!out.Item) throw new HttpError(400, 'This request is no longer there.')
  return toRequest(out.Item)
}

export async function markApproved(r: AccessRequest, now = new Date()): Promise<AccessRequest> {
  const decidedAt = now.toISOString()
  try {
    await ddb.send(new UpdateItemCommand({
      TableName: TABLE(), Key: reqKey(r.app, r.email), ConditionExpression: 'attribute_exists(pk)',
      UpdateExpression: 'SET #s = :s, decidedAt = :d', ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':s': s('approved'), ':d': s(decidedAt) },
    }))
  } catch (e) {
    // Expired in between: access is already given, so there is nothing left to mark.
    if (!isConditionFail(e)) throw e
  }
  return { ...r, status: 'approved', decidedAt }
}

/** Declining (or clearing an approved one) erases the request, so no contact is kept without a reason. */
export const deleteRequest = (app: string, email: string) =>
  ddb.send(new DeleteItemCommand({ TableName: TABLE(), Key: reqKey(app, email) }))
