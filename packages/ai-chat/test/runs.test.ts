import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiBusyError, MemoryRunStore, createAiRuns, isAiJob, type AiHandler, type AiJob, type AiRunsOptions } from '../src/server.ts';

const REF = { owner: 'u1', channel: 'chat' };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setup(options: Partial<AiRunsOptions> = {}) {
  const store = new MemoryRunStore();
  const jobs: AiJob[] = [];
  const runs = createAiRuns({ store, dispatch: async (job) => void jobs.push(job), ...options });
  const work = (handler: AiHandler<unknown>) => runs.work(jobs.at(-1) as AiJob, handler);
  return { store, jobs, runs, work };
}
/** Resolves when the run is stopped or time runs out, like a model call. */
const untilAborted = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason as Error)));

describe('ai runs', () => {
  it('streams the answer, then saves it before it counts as done', async () => {
    const { runs, work, jobs } = setup();
    const started = await runs.start(REF, { input: { q: 'hi' } });
    expect(started).toMatchObject({ status: 'queued', text: '' });
    expect(isAiJob(jobs[0])).toBe(true);
    const seen: unknown[] = [];
    const save = vi.fn(async () => void seen.push((await runs.current(REF))?.status));
    const done = work(async (ctx) => {
      expect(ctx.input).toEqual({ q: 'hi' });
      ctx.step('search');
      await vi.advanceTimersByTimeAsync(500);
      seen.push((await runs.current(REF))?.step);
      ctx.step(null);
      ctx.show('Hel');
      await vi.advanceTimersByTimeAsync(500);
      seen.push((await runs.current(REF))?.text);
      return { text: 'Hello', save };
    });
    await vi.runAllTimersAsync();
    await done;
    expect(seen).toEqual(['search', 'Hel', 'running']);
    expect(await runs.current(REF)).toMatchObject({ status: 'done', text: 'Hello', step: null });
  });

  it('answers one question at a time, and the same request only once', async () => {
    const { runs, jobs } = setup();
    const first = await runs.start(REF, { input: 1, requestId: 'r1' });
    expect((await runs.start(REF, { input: 1, requestId: 'r1' })).id).toBe(first.id);
    await expect(runs.start(REF, { input: 2, requestId: 'r2' })).rejects.toThrow(AiBusyError);
    expect(jobs).toHaveLength(1);
  });

  it('leaves nothing behind when the limits or the worker refuse', async () => {
    const { runs, jobs } = setup();
    await expect(runs.start(REF, { input: 1, before: async () => { throw new Error('quota'); } })).rejects.toThrow('quota');
    expect(jobs).toHaveLength(0);
    expect(await runs.current(REF)).toBeNull();
  });

  it('works a job once even when it is delivered twice', async () => {
    const { runs, work } = setup();
    await runs.start(REF, { input: 1 });
    const handler = vi.fn(async () => ({ text: 'a' }));
    await Promise.all([work(handler), work(handler)]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('stops on request and keeps what the handler made of it', async () => {
    const { runs, work } = setup();
    await runs.start(REF, { input: 1 });
    const save = vi.fn(async () => undefined);
    const done = work(async (ctx) => {
      ctx.show('Half');
      await untilAborted(ctx.signal).catch(() => undefined);
      expect(ctx.stopped()).toBe(true);
      return { text: 'Half', save };
    });
    await vi.advanceTimersByTimeAsync(500);
    await runs.stop(REF);
    await vi.advanceTimersByTimeAsync(3000);
    await done;
    expect(save).toHaveBeenCalledOnce();
    expect(await runs.current(REF)).toMatchObject({ status: 'stopped', text: 'Half' });
  });

  it('does not save an answer to a deleted chat', async () => {
    const { runs, work } = setup();
    await runs.start(REF, { input: 1 });
    const save = vi.fn(async () => undefined);
    await work(async () => {
      await runs.forget(REF);
      return { text: 'late', save };
    });
    expect(save).not.toHaveBeenCalled();
    expect(await runs.current(REF)).toBeNull();
  });

  it('offers a retry after a failure, but not once something was done', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { runs, work, jobs } = setup();
    await runs.start(REF, { input: 'q' });
    await work(async () => { throw new Error('model is down'); });
    expect(await runs.current(REF)).toMatchObject({ status: 'failed', canRetry: true });
    expect(await runs.retry(REF)).toMatchObject({ status: 'queued' });
    expect(jobs).toHaveLength(2);
    await work(async (ctx) => {
      expect(ctx.input).toBe('q');
      await ctx.record({ kind: 'saved' });
      throw new Error('model is down');
    });
    expect(await runs.current(REF)).toMatchObject({ status: 'failed', canRetry: false, items: [{ kind: 'saved' }] });
    expect(await runs.retry(REF)).toBeNull();
  });

  it('turns a dead run into a failed one and lets the person go on', async () => {
    const { runs } = setup();
    await runs.start(REF, { input: 1 });
    expect(await runs.busy(REF)).toBe(true);
    vi.advanceTimersByTime(31_000);
    expect(await runs.busy(REF)).toBe(false);
    expect(await runs.current(REF)).toMatchObject({ status: 'failed' });
    await expect(runs.start(REF, { input: 2 })).resolves.toMatchObject({ status: 'queued' });
  });

  it('keeps a silent but living run alive and ends it at the deadline', async () => {
    vi.useRealTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { runs, work } = setup({ staleMs: 120, beatMs: 20, flushMs: 10, deadlineMs: 300 });
    await runs.start(REF, { input: 1 });
    const done = work((ctx) => untilAborted(ctx.signal));
    await new Promise((r) => setTimeout(r, 200));
    expect(await runs.current(REF)).toMatchObject({ status: 'running' });
    await done;
    expect(await runs.current(REF)).toMatchObject({ status: 'failed' });
  });

  it('announces an answer only when no page picked it up', async () => {
    const onUnseen = vi.fn(async () => undefined);
    const { runs, work } = setup({ onUnseen });
    await runs.start(REF, { input: 1 });
    const watched = work(async () => ({ text: 'a' }));
    await vi.advanceTimersByTimeAsync(1000);
    await runs.current(REF);
    await vi.runAllTimersAsync();
    await watched;
    expect(onUnseen).not.toHaveBeenCalled();
    await runs.start(REF, { input: 2 });
    const alone = work(async () => ({ text: 'b' }));
    await vi.runAllTimersAsync();
    await alone;
    expect(onUnseen).toHaveBeenCalledWith(expect.objectContaining({ text: 'b' }));
  });
});
