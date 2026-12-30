import { type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { RunPatch, RunRef, RunStore, StoredRun } from './runs.ts';
/** For tests and local dev servers. */
export declare class MemoryRunStore implements RunStore {
    readonly runs: Map<string, StoredRun>;
    private key;
    get(ref: RunRef): Promise<StoredRun | null>;
    begin(run: StoredRun, aliveSince: number): Promise<boolean>;
    patch(ref: RunRef, id: string, from: readonly StoredRun['status'][], patch: RunPatch): Promise<StoredRun | null>;
    remove(ref: RunRef): Promise<void>;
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
/** One small item per conversation in the app's own table. */
export declare class DynamoRunStore implements RunStore {
    private readonly o;
    constructor(options: DynamoRunStoreOptions);
    private parse;
    get(ref: RunRef): Promise<StoredRun | null>;
    begin(run: StoredRun, aliveSince: number): Promise<boolean>;
    patch(ref: RunRef, id: string, from: readonly StoredRun['status'][], patch: RunPatch): Promise<StoredRun | null>;
    remove(ref: RunRef): Promise<void>;
}
