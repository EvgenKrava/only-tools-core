import { isActive, type AiRunStatus, type AiRunView } from './protocol.ts';

/** One conversation of one person. It has at most one answer in the making. */
export type RunRef = { owner: string; channel: string };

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
export type RunPatch = Partial<
  Pick<StoredRun, 'status' | 'text' | 'step' | 'items' | 'stopRequested' | 'beatAt' | 'seenAt'>
>;

export interface RunStore {
  get(ref: RunRef): Promise<StoredRun | null>;
  /** Replaces the conversation's run unless it is active with a beat at or after `aliveSince`. */
  begin(run: StoredRun, aliveSince: number): Promise<boolean>;
  /** Changes run `id` while its status is one of `from`. Returns the new state, or null if it did not apply. */
  patch(ref: RunRef, id: string, from: readonly AiRunStatus[], patch: RunPatch): Promise<StoredRun | null>;
  remove(ref: RunRef): Promise<void>;
}

/** What the background worker receives. */
export type AiJob = RunRef & { job: 'ai-run'; runId: string };
export const isAiJob = (event: unknown): event is AiJob =>
  typeof event === 'object' && event !== null && (event as { job?: unknown }).job === 'ai-run';

/** The conversation is still being answered. */
export class AiBusyError extends Error {
  constructor() {
    super('the previous message is still being answered');
    this.name = 'AiBusyError';
  }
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

const ACTIVE: readonly AiRunStatus[] = ['queued', 'running'];
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const viewOf = (run: StoredRun): AiRunView => ({
  id: run.id,
  status: run.status,
  text: run.text,
  step: run.step,
  items: run.items,
  canRetry: run.status === 'failed' && run.items.length === 0,
  startedAt: run.startedAt,
});

export type AiRuns = ReturnType<typeof createAiRuns>;

export function createAiRuns({
  store,
  dispatch,
  onUnseen,
  deadlineMs = 100_000,
  flushMs = 400,
  beatMs = 2_000,
  staleMs = 30_000,
  graceMs = 4_000,
  now = Date.now,
  newId = () => crypto.randomUUID(),
}: AiRunsOptions) {
  const refOf = ({ owner, channel }: RunRef): RunRef => ({ owner, channel });

  async function launch(run: StoredRun, before?: () => Promise<void>): Promise<AiRunView> {
    if (!(await store.begin(run, now() - staleMs))) {
      const other = await store.get(run);
      if (other?.requestId === run.requestId) return viewOf(other);
      throw new AiBusyError();
    }
    try {
      await before?.();
      await dispatch({ job: 'ai-run', ...refOf(run), runId: run.id });
    } catch (err) {
      await store.remove(run);
      throw err;
    }
    return viewOf(run);
  }

  const fresh = (ref: RunRef, input: unknown, requestId: string): StoredRun => ({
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
    async start(
      ref: RunRef,
      { input, requestId = newId(), before }: { input: unknown; requestId?: string; before?: () => Promise<void> },
    ): Promise<AiRunView> {
      const last = await store.get(ref);
      if (last?.requestId === requestId) return viewOf(last);
      return launch(fresh(ref, input, requestId), before);
    },

    /** The state to show. Reading a finished answer marks it as seen; a dead run turns into a failed one. */
    async current(ref: RunRef): Promise<AiRunView | null> {
      let run = await store.get(ref);
      if (run && isActive(run) && run.beatAt < now() - staleMs)
        run = (await store.patch(ref, run.id, ACTIVE, { status: 'failed', step: null })) ?? (await store.get(ref));
      if (run && !isActive(run) && run.seenAt === 0) await store.patch(ref, run.id, [run.status], { seenAt: now() });
      return run && viewOf(run);
    },

    /** Whether an answer is being written right now. */
    async busy(ref: RunRef): Promise<boolean> {
      const run = await store.get(ref);
      return run !== null && isActive(run) && run.beatAt >= now() - staleMs;
    },

    async stop(ref: RunRef): Promise<void> {
      const run = await store.get(ref);
      if (run && isActive(run)) await store.patch(ref, run.id, ACTIVE, { stopRequested: true });
    },

    /** Asks the failed question again; null when there is nothing that may be repeated. */
    async retry(ref: RunRef, before?: () => Promise<void>): Promise<AiRunView | null> {
      const run = await store.get(ref);
      if (!run) return null;
      if (isActive(run)) return viewOf(run);
      if (!viewOf(run).canRetry) return null;
      return launch(fresh(ref, run.input, newId()), before);
    },

    forget: (ref: RunRef): Promise<void> => store.remove(ref),

    /** The background side: writes one answer. Safe to call twice for a job, as Lambda may do. */
    async work<Input>(job: AiJob, handler: AiHandler<Input>): Promise<void> {
      const ref = refOf(job);
      const claimed = await store.patch(ref, job.runId, ['queued'], { status: 'running', beatAt: now() });
      if (!claimed) return;

      const abort = new AbortController();
      const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(deadlineMs)]);
      const live: { text: string; step: string | null; items: unknown[] } = { text: '', step: null, items: [] };
      let stopped = claimed.stopRequested;
      let gone = false;
      let dirty = false;
      let writtenAt = now();
      let writing: Promise<void> = Promise.resolve();
      let queued = 0;

      const write = async () => {
        dirty = false;
        writtenAt = now();
        const state = await store.patch(ref, job.runId, ['running'], { ...live, items: [...live.items], beatAt: now() });
        if (!state) gone = true;
        else if (state.stopRequested) stopped = true;
        if (gone || stopped) abort.abort(new Error(gone ? 'the run is gone' : 'stopped by the person'));
      };
      /** One write at a time, in order. */
      const flush = (): Promise<void> => {
        queued += 1;
        const next = writing.then(write).finally(() => {
          queued -= 1;
        });
        writing = next.catch((err: unknown) => {
          dirty = true;
          console.error('ai run: progress not stored', err);
        });
        return next;
      };
      const timer = setInterval(() => {
        if (queued === 0 && (dirty || now() - writtenAt >= beatMs)) void flush().catch(() => undefined);
      }, flushMs);
      if (stopped) abort.abort(new Error('stopped by the person'));

      let status: AiRunStatus = 'failed';
      try {
        const answer = await handler({
          ...ref,
          input: claimed.input as Input,
          signal,
          show(text) {
            if (text === live.text) return;
            live.text = text;
            dirty = true;
          },
          step(name) {
            if (name === live.step) return;
            live.step = name;
            dirty = true;
          },
          async record(...items) {
            if (items.length === 0) return;
            live.items.push(...items);
            await flush();
          },
          stopped: () => stopped,
        });
        live.text = answer.text;
        // Someone may have deleted the chat a moment ago; the answer must not bring it back.
        await flush();
        if (!gone) await answer.save?.();
        status = stopped ? 'stopped' : 'done';
      } catch (err) {
        if (stopped) status = 'stopped';
        else if (!gone) console.error('ai run failed', err);
      } finally {
        clearInterval(timer);
        await writing;
      }
      if (gone) return;
      const final = await store.patch(ref, job.runId, ['running'], { ...live, step: null, status, beatAt: now() });
      if (!final || status !== 'done' || !onUnseen) return;
      await sleep(graceMs);
      const after = await store.get(ref);
      if (after?.id !== job.runId || after.seenAt > 0) return;
      try {
        await onUnseen(after);
      } catch (err) {
        console.error('ai run: could not announce the answer', err);
      }
    },
  };
}
