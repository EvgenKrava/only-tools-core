import { DeleteCommand, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { isActive } from "./protocol.js";
/** For tests and local dev servers. */
export class MemoryRunStore {
    runs = new Map();
    key = (ref) => `${ref.owner}|${ref.channel}`;
    async get(ref) {
        return structuredClone(this.runs.get(this.key(ref)) ?? null);
    }
    async begin(run, aliveSince) {
        const old = this.runs.get(this.key(run));
        if (old && isActive(old) && old.beatAt >= aliveSince)
            return false;
        this.runs.set(this.key(run), structuredClone(run));
        return true;
    }
    async patch(ref, id, from, patch) {
        const run = this.runs.get(this.key(ref));
        if (!run || run.id !== id || !from.includes(run.status))
            return null;
        Object.assign(run, structuredClone(patch));
        return structuredClone(run);
    }
    async remove(ref) {
        this.runs.delete(this.key(ref));
    }
}
const conflict = (err) => err.name === 'ConditionalCheckFailedException';
/** One small item per conversation in the app's own table. */
export class DynamoRunStore {
    o;
    constructor(options) {
        this.o = { ttlAttribute: 'ttl', keepSeconds: 86_400, ...options };
    }
    parse(item) {
        if (!item)
            return null;
        const run = { ...item };
        for (const name of [this.o.ttlAttribute, ...Object.keys(this.o.key(item))])
            delete run[name];
        return run;
    }
    async get(ref) {
        const res = await this.o.client.send(new GetCommand({ TableName: this.o.table, Key: this.o.key(ref), ConsistentRead: true }));
        return this.parse(res.Item);
    }
    async begin(run, aliveSince) {
        try {
            await this.o.client.send(new PutCommand({
                TableName: this.o.table,
                Item: { ...run, ...this.o.key(run), [this.o.ttlAttribute]: Math.floor(run.beatAt / 1000) + this.o.keepSeconds },
                ConditionExpression: 'attribute_not_exists(#id) OR NOT #status IN (:queued, :running) OR #beat < :alive',
                ExpressionAttributeNames: { '#id': 'id', '#status': 'status', '#beat': 'beatAt' },
                ExpressionAttributeValues: { ':queued': 'queued', ':running': 'running', ':alive': aliveSince },
            }));
            return true;
        }
        catch (err) {
            if (conflict(err))
                return false;
            throw err;
        }
    }
    async patch(ref, id, from, patch) {
        const names = { '#id': 'id', '#status': 'status' };
        const values = { ':id': id };
        from.forEach((s, i) => (values[`:from${i}`] = s));
        const sets = Object.entries(patch).map(([name, value], i) => {
            names[`#p${i}`] = name;
            values[`:p${i}`] = value;
            return `#p${i} = :p${i}`;
        });
        try {
            const res = await this.o.client.send(new UpdateCommand({
                TableName: this.o.table,
                Key: this.o.key(ref),
                UpdateExpression: `SET ${sets.join(', ')}`,
                ConditionExpression: `#id = :id AND #status IN (${from.map((_, i) => `:from${i}`).join(', ')})`,
                ExpressionAttributeNames: names,
                ExpressionAttributeValues: values,
                ReturnValues: 'ALL_NEW',
            }));
            return this.parse(res.Attributes);
        }
        catch (err) {
            if (conflict(err))
                return null;
            throw err;
        }
    }
    async remove(ref) {
        await this.o.client.send(new DeleteCommand({ TableName: this.o.table, Key: this.o.key(ref) }));
    }
}
