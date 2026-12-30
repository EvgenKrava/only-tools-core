import { type AiRunStatus, type AiRunView } from './protocol.ts';
/** One conversation of one person. It has at most one answer in the making. */
export type RunRef = {
    owner: string;
    channel: string;
};
export type StoredRun = RunRef & {
    id: string;
    /** Chosen by the browser, so a question sent twice over a bad connection is asked once. */
    requestId: string;
    status: AiRunStatus;
    text: string;
    step: string | null;
    items: unknown[];
    /** What the worker needs to answer; kept for a retry. */
    input: unknown;
    stopRequested: boolean;
    startedAt: string;
    /** Epoch ms of the worker's last sign of life. */
    beatAt: number;
    /** Epoch ms when a page first received the finished answer; 0 until then. */
    seenAt: number;
};
export type RunPatch = Partial<Pick<StoredRun, 'status' | 'text' | 'step' | 'items' | 'stopRequested' | 'beatAt' | 'seenAt'>>;
export interface RunStore {
    get(ref: RunRef): Promise<StoredRun | null>;
    /** Replaces the conversation's run unless it is active with a beat at or after `aliveSince`. */
    begin(run: StoredRun, aliveSince: number): Promise<boolean>;
    /** Changes run `id` while its status is one of `from`. Returns the new state, or null if it did not apply. */
    patch(ref: RunRef, id: string, from: readonly AiRunStatus[], patch: RunPatch): Promise<StoredRun | null>;
    remove(ref: RunRef): Promise<void>;
}
/** What the background worker receives. */
export type AiJob = RunRef & {
    job: 'ai-run';
    runId: string;
};
export declare const isAiJob: (event: unknown) => event is AiJob;
/** The conversation is still being answered. */
export declare class AiBusyError extends Error {
    constructor();
}
export type AiAnswer = {
    text: string;
    /** Stores the answer in the app's own chat. Called before the run counts as finished, never for a deleted run. */
    save?: () => Promise<void>;
};
export type AiContext<Input> = RunRef & {
    input: Input;
    /** Aborts when the person stops the answer, deletes the chat, or time runs out. */
    signal: AbortSignal;
    /** Shows the whole answer so far. Cheap: writes are batched. */
    show(text: string): void;
    /** Says what the assistant is busy with; null for plain thinking. */
    step(name: string | null): void;
    /** Records things already done. Resolves once stored, so a crash can't hide them. */
    record(...items: unknown[]): Promise<void>;
    /** True after the person pressed Stop. */
    stopped(): boolean;
};
export type AiHandler<Input> = (ctx: AiContext<Input>) => Promise<AiAnswer>;
export type AiRunsOptions = {
    store: RunStore;
    /** Starts the background worker and returns without waiting for the answer. */
    dispatch: (job: AiJob) => Promise<void>;
    /** Called when the answer is ready and no open page has picked it up: the place for a push. */
    onUnseen?: (run: StoredRun) => Promise<void>;
    /** The longest one answer may take. Keep it well under the Lambda timeout. */
    deadlineMs?: number;
    flushMs?: number;
    beatMs?: number;
    /** A run without a sign of life for this long has died. */
    staleMs?: number;
    /** How long an open page gets to pick the answer up before it counts as unseen. */
    graceMs?: number;
    now?: () => number;
    newId?: () => string;
};
export type AiRuns = ReturnType<typeof createAiRuns>;
export declare function createAiRuns({ store, dispatch, onUnseen, deadlineMs, flushMs, beatMs, staleMs, graceMs, now, newId, }: AiRunsOptions): {
    /**
     * Starts answering in the background. `before` runs once the conversation is reserved and before the
     * worker starts: check limits and save the question there. If it throws, the run never existed.
     * Throws AiBusyError while another answer is being written.
     */
    start(ref: RunRef, { input, requestId, before }: {
        input: unknown;
        requestId?: string;
        before?: () => Promise<void>;
    }): Promise<AiRunView>;
    /** The state to show. Reading a finished answer marks it as seen; a dead run turns into a failed one. */
    current(ref: RunRef): Promise<AiRunView | null>;
    /** Whether an answer is being written right now. */
    busy(ref: RunRef): Promise<boolean>;
    stop(ref: RunRef): Promise<void>;
    /** Asks the failed question again; null when there is nothing that may be repeated. */
    retry(ref: RunRef, before?: () => Promise<void>): Promise<AiRunView | null>;
    forget: (ref: RunRef) => Promise<void>;
    /** The background side: writes one answer. Safe to call twice for a job, as Lambda may do. */
    work<Input>(job: AiJob, handler: AiHandler<Input>): Promise<void>;
};
