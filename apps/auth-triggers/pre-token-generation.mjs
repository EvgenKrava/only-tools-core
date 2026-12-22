// Cognito pre-token-generation trigger: remembers the first and the last day a person opened an app.
// Apps refresh their tokens hourly while in use, so one row per person per app client is enough to
// count who came and who returned. No app has to send anything.
// Cognito fails the sign-in when this trigger fails, so every error and slow write is swallowed.
import { DynamoDBClient, UpdateItemCommand } from '@aws-sdk/client-dynamodb'

const ddb = new DynamoDBClient({ maxAttempts: 1 })
const WRITE_TIMEOUT_MS = 1000

export const handler = async (event) => {
  try {
    const sub = event.request.userAttributes.sub
    const clientId = event.callerContext.clientId
    const groups = event.request.groupConfiguration?.groupsToOverride ?? []
    // Our own visits would drown the numbers while there are few users.
    if (!sub || !clientId || groups.includes('platform-admin')) return event
    await ddb.send(new UpdateItemCommand({
      TableName: process.env.ADMIN_TABLE,
      Key: { pk: { S: `visit#${clientId}#${sub}` } },
      UpdateExpression: 'SET firstDay = if_not_exists(firstDay, :d), lastDay = :d',
      ExpressionAttributeValues: { ':d': { S: new Date().toISOString().slice(0, 10) } },
    }), { abortSignal: AbortSignal.timeout(WRITE_TIMEOUT_MS) })
  } catch (e) {
    console.warn('visit not recorded', e?.name)
  }
  return event
}
