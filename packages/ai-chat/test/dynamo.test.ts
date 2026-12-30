import { describe, expect, it } from 'vitest';
import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { DynamoRunStore, type StoredRun } from '../src/server.ts';

const run: StoredRun = {
  owner: 'u1', channel: 'chat', id: 'r1', requestId: 'q1', status: 'queued', text: '', step: null, items: [], input: 1,
  stopRequested: false, startedAt: '2026-12-30T00:00:00.000Z', beatAt: 5000, seenAt: 0,
};
function setup(answer: () => unknown) {
  const sent: Record<string, unknown>[] = [];
  const client = { send: async (c: { input: Record<string, unknown> }) => (sent.push(c.input), answer()) };
  const store = new DynamoRunStore({
    client: client as unknown as Pick<DynamoDBDocumentClient, 'send'>,
    table: 't',
    key: (r) => ({ pk: `USER#${r.owner}`, sk: `AIRUN#${r.channel}` }),
  });
  return { sent, store };
}
const conflict = () => {
  throw Object.assign(new Error('x'), { name: 'ConditionalCheckFailedException' });
};

describe('DynamoRunStore', () => {
  it('reads a run without the table keys', async () => {
    const { store } = setup(() => ({ Item: { ...run, pk: 'USER#u1', sk: 'AIRUN#chat', ttl: 1 } }));
    expect(await store.get(run)).toEqual(run);
  });
  it('puts a run with an expiry only over a finished or dead one', async () => {
    const { store, sent } = setup(() => ({}));
    expect(await store.begin(run, 1000)).toBe(true);
    expect(sent[0]).toMatchObject({ Item: { sk: 'AIRUN#chat', ttl: 86_405 }, ExpressionAttributeValues: { ':alive': 1000 } });
    expect(await setup(conflict).store.begin(run, 1000)).toBe(false);
  });
  it('patches only the named run in the named states', async () => {
    const { store, sent } = setup(() => ({ Attributes: { ...run, text: 'a', pk: 'x', sk: 'y', ttl: 1 } }));
    expect(await store.patch(run, 'r1', ['queued', 'running'], { text: 'a' })).toMatchObject({ id: 'r1', text: 'a' });
    expect(sent[0]).toMatchObject({
      UpdateExpression: 'SET #p0 = :p0',
      ConditionExpression: '#id = :id AND #status IN (:from0, :from1)',
      ExpressionAttributeValues: { ':id': 'r1', ':from0': 'queued', ':from1': 'running', ':p0': 'a' },
    });
    expect(await setup(conflict).store.patch(run, 'r1', ['queued'], { text: 'a' })).toBeNull();
  });
});
