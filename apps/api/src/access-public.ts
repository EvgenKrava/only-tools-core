// POST /api/access: the public "Request access" form and the enquiry form of /pilot; POST /api/hit: the visit counter
// (visits.ts). Their own Lambda with its own small role, so what is open to strangers cannot reach the user pool.
// Spam guards: a hidden field only bots fill in, a daily limit per visitor and one for everybody, an API
// Gateway throttle on this route, and nothing is ever emailed to the address in the form.
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda'
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { INVITE_APPS, LIMITS, bump, ipKey, parseRequest, saveRequest, visitorIp, type InviteApp } from './access'
import { isLead, parseLead, saveLead } from './leads'
import { HttpError } from './roles'
import { saveHit } from './visits'

const sns = new SNSClient({})
const MAX_BODY = 4000

const json = (status: number, body: unknown): APIGatewayProxyResultV2 => ({
  statusCode: status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body),
})

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  try {
    if (event.routeKey === 'POST /api/hit') {
      await saveHit(event.headers.origin, bodyOf(event))
      return { statusCode: 204 }
    }
    await submit(event)
    // The same answer for a new and a repeated request: the form must not tell who already asked.
    return json(201, { ok: true })
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message })
    console.error(e)
    return json(500, { error: 'Something went wrong' })
  }
}

const bodyOf = (event: APIGatewayProxyEventV2): string =>
  event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? ''

async function submit(event: APIGatewayProxyEventV2): Promise<void> {
  const raw = bodyOf(event)
  if (raw.length > MAX_BODY) throw new HttpError(400, 'Too long')
  let body: unknown
  try { body = JSON.parse(raw) } catch { throw new HttpError(400, 'Bad request') }
  const lead = isLead(body) ? parseLead(body) : null
  const request = lead ? null : parseRequest(body)
  if ((body as { website?: unknown }).website) return

  const day = new Date().toISOString().slice(0, 10)
  const ttl = Math.floor(Date.now() / 1000) + 2 * 86_400
  const prefix = lead ? 'lead-' : ''
  const ip = visitorIp(event.headers['x-forwarded-for'], event.requestContext.http.sourceIp)
  if (await bump('RATE', `${prefix}ip#${ipKey(ip, day)}`, ttl) > LIMITS.perIp) throw new HttpError(429, 'Too many requests')
  if (await bump('RATE', `${prefix}all#${day}`, ttl) > LIMITS.perDay) throw new HttpError(429, 'Too many requests')

  if (lead) {
    await saveLead(lead)
    await notify('lead', day, ttl).catch((e) => console.error('after save', e))
    return
  }
  if (!request || !(await saveRequest(request))) return
  // The request is saved: a failed counter or notice must not show the visitor an error.
  const results = await Promise.allSettled([bump('TOTAL', request.app), notify(request.app, day, ttl)])
  for (const r of results) if (r.status === 'rejected') console.error('after save', r.reason)
}

/** Tells the owner by email. No contact details in it: mailboxes don't forget after 90 days, the table does. */
async function notify(what: InviteApp | 'lead', day: string, ttl: number): Promise<void> {
  if (await bump('RATE', `${what === 'lead' ? 'lead-' : ''}notice#${day}`, ttl) > LIMITS.noticesPerDay) return
  const link = `${process.env.SITE_URL}/admin?tab=users`
  await sns.send(new PublishCommand({
    TopicArn: process.env.TOPIC_ARN!,
    ...(what === 'lead'
      ? { Subject: 'Only Tools: new business enquiry', Message: `Someone described a task on the pilot page. Reply within 1-2 working days.\n\nRead it: ${link}` }
      : { Subject: `Only Tools: access request for ${INVITE_APPS[what]}`, Message: `Someone asked for access to ${INVITE_APPS[what]}.\n\nApprove or decline: ${link}` }),
  }))
}
