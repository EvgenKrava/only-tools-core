import * as cognito from './cognito'
import { markApproved, type AccessRequest } from './access'
import { HttpError } from './roles'

/** What a self-registered account gets from the post-confirmation trigger, which does not run for invites. */
const OPEN_APPS = ['carlog-user', 'foodlog-user']

/** Gives the person the app's role. Someone without an account is invited (Cognito emails a temporary
 *  password); someone who has one gets no email, so the admin panel offers to write to them. */
export async function approve(request: AccessRequest): Promise<{ request: AccessRequest; invited: boolean }> {
  const group = `${request.app}-user`
  const accounts = await cognito.findByEmail(request.email)
  if (accounts.some((u) => !u.enabled)) throw new HttpError(400, 'This account is disabled. Enable it first.')
  if (accounts.length) for (const u of accounts) await cognito.addToGroup(u.username, group)
  else await cognito.invite(request.email, [...OPEN_APPS, group])
  return { request: await markApproved(request), invited: !accounts.length }
}
