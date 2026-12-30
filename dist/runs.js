import { isActive } from "./protocol.js";
export const isAiJob = (event) => typeof event === 'object' && event !== null && event.job === 'ai-run';
/** The conversation is still being answered. */
export class AiBusyError extends Error {
    constructor() {
        super('the previous message is still being answered');
        this.name = 'AiBusyError';
    }
}
const ACTIVE = ['queued', 'running'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const viewOf = (run) => ({
    id: run.id,
    status: run.status,
    text: run.text,
    step: run.step,
    items: run.items,
    canRetry: run.status === 'failed' && run.items.length === 0,
    startedAt: run.startedAt,
});
export function createAiRuns({ store, dispatch, onUnseen, deadlineMs = 100_000, flushMs = 400, beatMs = 2_000, staleMs = 30_000, graceMs = 4_000, now = Date.now, newId = () => crypto.randomUUID(), }) {
    const refOf = ({ owner, channel }) => ({ owner, channel });
    async function launch(run, before) {
        if (!(await store.begin(run, now() - staleMs))) {
            const other = await store.get(run);
            if (other?.requestId === run.requestId)
                return viewOf(other);
            throw new AiBusyError();
        }
        try {
            await before?.();
            await dispatch({ job: 'ai-run', ...refOf(run), runId: run.id });
        }
        catch (err) {
            await store.remove(run);
            throw err;
        }
        return viewOf(run);
    }
    const fresh = (ref, input, requestId) => ({
        ...refOf(ref),
        id: newId(),
        requestId,
        status: 'queued',
        text: '',
        step: null,
        items: [],
        input,
        stopRequested: false,
        startedAt: new Date(now()).toISOString(),
        beatAt: now(),
        seenAt: 0,
    });
    return {
        /**
         * Starts answering in the background. `before` runs once the conversation is reserved and before the
         * worker starts: check limits and save the question there. If it throws, the run never existed.
         * Throws AiBusyError while another answer is being written.
         */
        async start(ref, { input, requestId = newId(), before }) {
            const last = await store.get(ref);
            if (last?.requestId === requestId)
                return viewOf(last);
            return launch(fresh(ref, input, requestId), before);
        },
        /** The state to show. Reading a finished answer marks it as seen; a dead run turns into a failed one. */
        async current(ref) {
            let run = await store.get(ref);
            if (run && isActive(run) && run.beatAt < now() - staleMs)
                run = (await store.patch(ref, run.id, ACTIVE, { status: 'failed', step: null })) ?? (await store.get(ref));
            if (run && !isActive(run) && run.seenAt === 0)
                await store.patch(ref, run.id, [run.status], { seenAt: now() });
            return run && viewOf(run);
        },
        /** Whether an answer is being written right now. */
        async busy(ref) {
            const run = await store.get(ref);
            return run !== null && isActive(run) && run.beatAt >= now() - staleMs;
        },
        async stop(ref) {
            const run = await store.get(ref);
            if (run && isActive(run))
                await store.patch(ref, run.id, ACTIVE, { stopRequested: true });
        },
        /** Asks the failed question again; null when there is nothing that may be repeated. */
        async retry(ref, before) {
            const run = await store.get(ref);
            if (!run)
                return null;
            if (isActive(run))
                return viewOf(run);
            if (!viewOf(run).canRetry)
                return null;
            return launch(fresh(ref, run.input, newId()), before);
        },
        forget: (ref) => store.remove(ref),
        /** The background side: writes one answer. Safe to call twice for a job, as Lambda may do. */
        async work(job, handler) {
            const ref = refOf(job);
            const claimed = await store.patch(ref, job.runId, ['queued'], { status: 'running', beatAt: now() });
            if (!claimed)
                return;
            const abort = new AbortController();
            const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(deadlineMs)]);
            const live = { text: '', step: null, items: [] };
            let stopped = claimed.stopRequested;
            let gone = false;
            let dirty = false;
            let writtenAt = now();
            let writing = Promise.resolve();
            let queued = 0;
            const write = async () => {
                dirty = false;
                writtenAt = now();
                const state = await store.patch(ref, job.runId, ['running'], { ...live, items: [...live.items], beatAt: now() });
                if (!state)
                    gone = true;
                else if (state.stopRequested)
                    stopped = true;
                if (gone || stopped)
                    abort.abort(new Error(gone ? 'the run is gone' : 'stopped by the person'));
            };
            /** One write at a time, in order. */
            const flush = () => {
                queued += 1;
                const next = writing.then(write).finally(() => {
                    queued -= 1;
                });
                writing = next.catch((err) => {
                    dirty = true;
                    console.error('ai run: progress not stored', err);
                });
                return next;
            };
            const timer = setInterval(() => {
                if (queued === 0 && (dirty || now() - writtenAt >= beatMs))
                    void flush().catch(() => undefined);
            }, flushMs);
            if (stopped)
                abort.abort(new Error('stopped by the person'));
            let status = 'failed';
            try {
                const answer = await handler({
                    ...ref,
                    input: claimed.input,
                    signal,
                    show(text) {
                        if (text === live.text)
                            return;
                        live.text = text;
                        dirty = true;
                    },
                    step(name) {
                        if (name === live.step)
                            return;
                        live.step = name;
                        dirty = true;
                    },
                    async record(...items) {
                        if (items.length === 0)
                            return;
                        live.items.push(...items);
                        await flush();
                    },
                    stopped: () => stopped,
                });
                live.text = answer.text;
                // Someone may have deleted the chat a moment ago; the answer must not bring it back.
                await flush();
                if (!gone)
                    await answer.save?.();
                status = stopped ? 'stopped' : 'done';
            }
            catch (err) {
                if (stopped)
                    status = 'stopped';
                else if (!gone)
                    console.error('ai run failed', err);
            }
            finally {
                clearInterval(timer);
                await writing;
            }
            if (gone)
                return;
            const final = await store.patch(ref, job.runId, ['running'], { ...live, step: null, status, beatAt: now() });
            if (!final || status !== 'done' || !onUnseen)
                return;
            await sleep(graceMs);
            const after = await store.get(ref);
            if (after?.id !== job.runId || after.seenAt > 0)
                return;
            try {
                await onUnseen(after);
            }
            catch (err) {
                console.error('ai run: could not announce the answer', err);
            }
        },
    };
}
