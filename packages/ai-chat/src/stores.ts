import { DeleteCommand, GetCommand, PutCommand, UpdateCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { isActive } from './protocol.ts';
import type { RunPatch, RunRef, RunStore, StoredRun } from './runs.ts';

/** For tests and local dev servers. */
export class MemoryRunStore implements RunStore {
  readonly runs = new Map<string, StoredRun>();
  private key = (ref: RunRef) => `${ref.owner}|${ref.channel}`;

  async get(ref: RunRef) {
    return structuredClone(this.runs.get(this.key(ref)) ?? null);
  }
  async begin(run: StoredRun, aliveSince: number) {
    const old = this.runs.get(this.key(run));
    if (old && isActive(old) && old.beatAt >= aliveSince) return false;
    this.runs.set(this.key(run), structuredClone(run));
    return true;
  }
  async patch(ref: RunRef, id: string, from: readonly StoredRun['status'][], patch: RunPatch) {
    const run = this.runs.get(this.key(ref));
    if (!run || run.id !== id || !from.includes(run.status)) return null;
    Object.assign(run, structuredClone(patch));
    return structuredClone(run);
  }
  async remove(ref: RunRef) {
    this.runs.delete(this.key(ref));
  }
}

export type DynamoRunStoreOptions = {
  client: Pick<DynamoDBDocumentClient, 'send'>;
  table: string;
  /** The primary key of a run in the app's own table. */
  key: (ref: RunRef) => Record<string, string>;
  /** The table's TTL attribute. */
  ttlAttribute?: string;
  /** A finished run is only needed until the page has read it. */
  keepSeconds?: number;
};

const conflict = (err: unknown) => (err as { name?: string }).name === 'ConditionalCheckFailedException';

/** One small item per conversation in the app's own table. */
export class DynamoRunStore implements RunStore {
  private readonly o: Required<DynamoRunStoreOptions>;
  constructor(options: DynamoRunStoreOptions) {
    this.o = { ttlAttribute: 'ttl', keepSeconds: 86_400, ...options };
  }

  private parse(item: Record<string, unknown> | undefined): StoredRun | null {
    if (!item) return null;
    const run = { ...item };
    for (const name of [this.o.ttlAttribute, ...Object.keys(this.o.key(item as RunRef))]) delete run[name];
    return run as StoredRun;
  }

  async get(ref: RunRef) {
    const res = await this.o.client.send(
      new GetCommand({ TableName: this.o.table, Key: this.o.key(ref), ConsistentRead: true }),
    );
    return this.parse(res.Item);
  }

  async begin(run: StoredRun, aliveSince: number) {
    try {
      await this.o.client.send(
        new PutCommand({
          TableName: this.o.table,
          Item: { ...run, ...this.o.key(run), [this.o.ttlAttribute]: Math.floor(run.beatAt / 1000) + this.o.keepSeconds },
          ConditionExpression: 'attribute_not_exists(#id) OR NOT #status IN (:queued, :running) OR #beat < :alive',
          ExpressionAttributeNames: { '#id': 'id', '#status': 'status', '#beat': 'beatAt' },
          ExpressionAttributeValues: { ':queued': 'queued', ':running': 'running', ':alive': aliveSince },
        }),
      );
      return true;
    } catch (err) {
      if (conflict(err)) return false;
      throw err;
    }
  }

  async patch(ref: RunRef, id: string, from: readonly StoredRun['status'][], patch: RunPatch) {
    const names: Record<string, string> = { '#id': 'id', '#status': 'status' };
    const values: Record<string, unknown> = { ':id': id };
    from.forEach((s, i) => (values[`:from${i}`] = s));
    const sets = Object.entries(patch).map(([name, value], i) => {
      names[`#p${i}`] = name;
      values[`:p${i}`] = value;
      return `#p${i} = :p${i}`;
    });
    try {
      const res = await this.o.client.send(
        new UpdateCommand({
          TableName: this.o.table,
          Key: this.o.key(ref),
          UpdateExpression: `SET ${sets.join(', ')}`,
          ConditionExpression: `#id = :id AND #status IN (${from.map((_, i) => `:from${i}`).join(', ')})`,
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ReturnValues: 'ALL_NEW',
        }),
      );
      return this.parse(res.Attributes);
    } catch (err) {
      if (conflict(err)) return null;
      throw err;
    }
  }

  async remove(ref: RunRef) {
    await this.o.client.send(new DeleteCommand({ TableName: this.o.table, Key: this.o.key(ref) }));
  }
}
