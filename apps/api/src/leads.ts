// Enquiries from the business pages (/pilot). They come through the same public endpoint and table as access
// requests (access-public.ts), but have their own daily limits, so spam in one form cannot close the other.
// Enquiries live 90 days, then DynamoDB deletes them.
import { randomUUID } from 'node:crypto'
import { DeleteItemCommand, PutItemCommand, type AttributeValue } from '@aws-sdk/client-dynamodb'
import { KEEP_DAYS, TABLE, ddb, queryAll, s, type Lang } from './access'
import { HttpError } from './roles'

export interface NewLead { task: string; business: string; contact: string; lang: Lang }
export interface Lead extends NewLead { id: string; createdAt: string }

const MAX = { task: 1500, business: 200, contact: 200 }
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export const isLead = (body: unknown): boolean => (body as { kind?: unknown } | null)?.kind === 'pilot'

export function parseLead(body: unknown): NewLead {
  const b = body as Record<string, unknown>
  const task = text(b.task, MAX.task)
  const contact = text(b.contact, MAX.contact)
  if (!task) throw new HttpError(400, 'Describe the task.')
  // An email, a phone number or a Telegram name: too varied to check further than "not a typo of one letter".
  if (contact.length < 4) throw new HttpError(400, 'Leave a contact.')
  return { task, contact, business: text(b.business, MAX.business), lang: b.lang === 'uk' || b.lang === 'ru' ? b.lang : 'en' }
}

export async function saveLead(l: NewLead, now = new Date()): Promise<void> {
  const createdAt = now.toISOString()
  await ddb.send(new PutItemCommand({
    TableName: TABLE(),
    Item: {
      pk: s('LEAD'), sk: s(`${createdAt}#${randomUUID()}`), createdAt: s(createdAt),
      task: s(l.task), business: s(l.business), contact: s(l.contact), lang: s(l.lang),
      ttl: { N: String(Math.floor(now.getTime() / 1000) + KEEP_DAYS * 86_400) },
    },
  }))
}

const toLead = (i: Record<string, AttributeValue>): Lead => ({
  id: i.sk!.S!, createdAt: i.createdAt!.S!, task: i.task!.S!, business: i.business?.S ?? '', contact: i.contact!.S!,
  lang: (i.lang?.S ?? 'en') as Lang,
})

/** Newest first. */
export const listLeads = async (): Promise<Lead[]> =>
  (await queryAll('LEAD')).map(toLead).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

export const deleteLead = (id: string) =>
  ddb.send(new DeleteItemCommand({ TableName: TABLE(), Key: { pk: s('LEAD'), sk: s(id) } }))
