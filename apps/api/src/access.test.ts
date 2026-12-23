import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { SNSClient } from '@aws-sdk/client-sns'
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider'
import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { LIMITS, ipKey, parseRequest, visitorIp, type AccessRequest } from './access'
import { handler } from './access-public'
import { approve } from './approve'

describe('parseRequest', () => {
  it('normalises the email, cuts the note and falls back to English', () => {
    expect(parseRequest({ app: 'moneylog', email: '  Ann@Example.COM ', note: 'x'.repeat(999), lang: 'de' }))
      .toEqual({ app: 'moneylog', email: 'ann@example.com', note: 'x'.repeat(300), lang: 'en' })
  })
  it('refuses open apps, unknown apps and bad emails', () => {
    for (const app of ['carlog', 'platform-admin', '__proto__', 'toString', undefined])
      expect(() => parseRequest({ app, email: 'a@b.co' })).toThrow('Unknown app')
    for (const email of ['', 'nope', 'a@b', 'a"b@c.co', 'a\\b@c.co', 'a@b.co,c@d.co', `${'a'.repeat(250)}@b.co`, 5])
      expect(() => parseRequest({ app: 'moneylog', email })).toThrow('valid email')
  })
})

describe('visitor address', () => {
  it('ignores addresses the client put in the header itself', () => {
    expect(visitorIp('6.6.6.6, 203.0.113.7, 130.176.0.1', '130.176.0.1')).toBe('203.0.113.7')
    expect(visitorIp(undefined, '198.51.100.1')).toBe('198.51.100.1')
  })
  it('counts one IPv6 network as one visitor and changes daily', () => {
    expect(ipKey('2001:db8:1:2::1', 'd')).toBe(ipKey('2001:0db8:1:2:aaaa:bbbb:cccc:dddd', 'd'))
    expect(ipKey('2001:db8:1:2::1', 'd')).not.toBe(ipKey('2001:db8:1:3::1', 'd'))
    expect(ipKey('203.0.113.7', 'd1')).not.toBe(ipKey('203.0.113.7', 'd2'))
  })
})

// A tiny in-memory stand-in for the table, at the SDK's send() level.
type Cmd = { constructor: { name: string }; input: Record<string, any> }
const counters = new Map<string, number>()
const items = new Map<string, any>()
const published: any[] = []
const conditionFail = () => Object.assign(new Error('exists'), { name: 'ConditionalCheckFailedException' })

beforeEach(() => {
  counters.clear(); items.clear(); published.length = 0
  vi.spyOn(DynamoDBClient.prototype, 'send').mockImplementation((async (c: Cmd) => {
    const k = (o: any) => `${o.pk.S}/${o.sk.S}`
    if (c.constructor.name === 'PutItemCommand') {
      if (items.has(k(c.input.Item))) throw conditionFail()
      items.set(k(c.input.Item), c.input.Item); return {}
    }
    if (c.constructor.name === 'UpdateItemCommand' && c.input.UpdateExpression.startsWith('ADD')) {
      const n = (counters.get(k(c.input.Key)) ?? 0) + 1
      counters.set(k(c.input.Key), n); return { Attributes: { n: { N: String(n) } } }
    }
    return {}
  }) as never)
  vi.spyOn(SNSClient.prototype, 'send').mockImplementation((async (c: Cmd) => { published.push(c.input); return {} }) as never)
})
afterEach(() => vi.restoreAllMocks())

const post = (body: unknown, ip = '203.0.113.7') => handler({
  body: JSON.stringify(body), isBase64Encoded: false, headers: { 'x-forwarded-for': `${ip}, 130.176.0.1` },
  requestContext: { http: { sourceIp: '130.176.0.1' } },
} as unknown as APIGatewayProxyEventV2) as Promise<{ statusCode: number; body: string }>

describe('POST /api/access', () => {
  it('saves a request, counts it and sends a notice without the contact', async () => {
    expect((await post({ app: 'moneylog', email: 'ann@example.com', note: 'hi' })).statusCode).toBe(201)
    const saved = items.get('REQ/moneylog#ann@example.com')
    expect(saved.status.S).toBe('new')
    expect(Number(saved.ttl.N) - Date.now() / 1000).toBeCloseTo(90 * 86_400, -2)
    expect(counters.get('TOTAL/moneylog')).toBe(1)
    expect(published).toHaveLength(1)
    expect(JSON.stringify(published)).not.toContain('ann@example.com')
  })
  it('answers a repeat the same way but counts and notifies once', async () => {
    const [a, b] = [await post({ app: 'moneylog', email: 'ann@example.com' }), await post({ app: 'moneylog', email: 'ANN@example.com' })]
    expect(b).toEqual(a)
    expect(counters.get('TOTAL/moneylog')).toBe(1)
    expect(published).toHaveLength(1)
  })
  it('drops bots that fill in the hidden field', async () => {
    expect((await post({ app: 'moneylog', email: 'bot@example.com', website: 'http://spam' })).statusCode).toBe(201)
    expect(items.size).toBe(0)
  })
  it('limits one visitor without blocking another', async () => {
    for (let i = 0; i < LIMITS.perIp; i++) expect((await post({ app: 'moneylog', email: `a${i}@example.com` })).statusCode).toBe(201)
    expect((await post({ app: 'moneylog', email: 'more@example.com' })).statusCode).toBe(429)
    expect((await post({ app: 'moneylog', email: 'other@example.com' }, '198.51.100.9')).statusCode).toBe(201)
  })
  it('stops at the daily limit for everybody, and at fewer notices', async () => {
    for (let i = 0; i < LIMITS.perDay; i++) await post({ app: 'moneylog', email: `a${i}@example.com` }, `10.0.0.${i}`)
    expect((await post({ app: 'moneylog', email: 'late@example.com' }, '10.0.1.1')).statusCode).toBe(429)
    expect(items.size).toBe(LIMITS.perDay)
    expect(published).toHaveLength(LIMITS.noticesPerDay)
  })
  it('still succeeds when the notice fails', async () => {
    vi.spyOn(SNSClient.prototype, 'send').mockRejectedValue(new Error('down') as never)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await post({ app: 'moneylog', email: 'ann@example.com' })).statusCode).toBe(201)
  })
  it('refuses junk with 400', async () => {
    expect((await post(null)).statusCode).toBe(400)
    expect((await post({ app: 'moneylog', email: 'a@b.co', note: 'x'.repeat(5000) })).statusCode).toBe(400)
  })
})

describe('POST /api/access from the pilot page', () => {
  const lead = { kind: 'pilot', task: ' Repair orders ', business: '@shop', contact: '+380 00 000 00 00', lang: 'uk' }
  const leads = () => [...items.entries()].filter(([k]) => k.startsWith('LEAD/')).map(([, v]) => v)

  it('saves the enquiry for 90 days and sends a notice without the contact or the task', async () => {
    expect((await post(lead)).statusCode).toBe(201)
    expect(leads()).toHaveLength(1)
    expect(leads()[0]).toMatchObject({ task: { S: 'Repair orders' }, contact: { S: '+380 00 000 00 00' }, lang: { S: 'uk' } })
    expect(Number(leads()[0].ttl.N) - Date.now() / 1000).toBeCloseTo(90 * 86_400, -2)
    expect(published).toHaveLength(1)
    expect(JSON.stringify(published)).not.toMatch(/380|Repair/)
  })
  it('needs a task and a contact, and drops bots', async () => {
    expect((await post({ ...lead, task: ' ' })).statusCode).toBe(400)
    expect((await post({ ...lead, contact: 'a' })).statusCode).toBe(400)
    expect((await post({ ...lead, website: 'x' })).statusCode).toBe(201)
    expect(leads()).toHaveLength(0)
  })
  it('has its own limits: a full access form does not block enquiries', async () => {
    for (let i = 0; i <= LIMITS.perIp; i++) await post({ app: 'moneylog', email: `a${i}@example.com` })
    expect((await post(lead)).statusCode).toBe(201)
    for (let i = 1; i < LIMITS.perIp; i++) await post(lead)
    expect((await post(lead)).statusCode).toBe(429)
  })
  it('still succeeds when the notice fails', async () => {
    vi.spyOn(SNSClient.prototype, 'send').mockRejectedValue(new Error('down') as never)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await post(lead)).statusCode).toBe(201)
  })
})

describe('approve', () => {
  const request: AccessRequest = { app: 'moneylog', email: 'ann@example.com', note: '', lang: 'uk', status: 'new', createdAt: '2026-12-22T00:00:00Z' }
  const calls: { name: string; input: any }[] = []
  const pool = (users: any[]) => {
    calls.length = 0
    vi.spyOn(CognitoIdentityProviderClient.prototype, 'send').mockImplementation((async (c: Cmd) => {
      calls.push({ name: c.constructor.name, input: c.input })
      if (c.constructor.name === 'ListUsersCommand') return { Users: users }
      if (c.constructor.name === 'AdminCreateUserCommand') return { User: { Username: 'new-user' } }
      return { Groups: [] }
    }) as never)
  }
  const added = () => calls.filter((c) => c.name === 'AdminAddUserToGroupCommand').map((c) => `${c.input.Username}:${c.input.GroupName}`)

  it('gives an existing account the role and sends no invite', async () => {
    pool([{ Username: 'u1', Enabled: true }])
    const r = await approve(request)
    expect(r).toMatchObject({ invited: false, request: { status: 'approved' } })
    expect(added()).toEqual(['u1:moneylog-user'])
    expect(calls.some((c) => c.name === 'AdminCreateUserCommand')).toBe(false)
  })
  it('invites a new person with the open apps too', async () => {
    pool([])
    expect((await approve(request)).invited).toBe(true)
    expect(added()).toEqual(['new-user:carlog-user', 'new-user:foodlog-user', 'new-user:moneylog-user'])
  })
  it('does not let a disabled account back in', async () => {
    pool([{ Username: 'u1', Enabled: false }])
    await expect(approve(request)).rejects.toThrow('disabled')
    expect(added()).toEqual([])
  })
})
