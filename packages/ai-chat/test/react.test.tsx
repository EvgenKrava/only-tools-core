// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiAnswer, useAiRun, type AiRunView } from '../src/react.tsx';

const run = (over: Partial<AiRunView<string>> = {}): AiRunView<string> => ({
  id: 'r1', status: 'running', text: '', step: null, items: [], canRetry: false, startedAt: '', ...over,
});
let hidden = false;
beforeEach(() => {
  vi.useFakeTimers();
  hidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
/** In small steps: React applies updates only at the end of each act. */
const pass = async (ms: number) => {
  for (let left = ms; left >= 0; left -= 20) await act(() => vi.advanceTimersByTimeAsync(Math.min(20, left)));
};

function setup(first: AiRunView<string> | null) {
  const server = { now: first };
  const load = vi.fn(async () => server.now);
  const onFinished = vi.fn(async () => undefined);
  const retry = vi.fn(async () => run({ id: 'r2' }));
  function Chat() {
    const ai = useAiRun<string>({ channel: 'c', load, stop: async () => undefined, retry, onFinished });
    return (
      <>
        <AiAnswer state={ai} locale="en" steps={{ search: 'Searching…' }} renderItems={(i) => <b>{i.join()}</b>} />
        <span>{ai.busy ? 'busy' : 'free'}</span>
      </>
    );
  }
  render(<Chat />);
  return { server, load, onFinished, retry };
}
const shown = () => document.querySelector('.ai-bubble')?.textContent ?? '';

describe('useAiRun', () => {
  it('picks up an answer started before the page was opened and hands over once it is done', async () => {
    const { server, onFinished } = setup(run({ step: 'search' }));
    await pass(0);
    expect(screen.getByRole('status').textContent).toContain('Searching…');
    server.now = run({ text: 'Hello', items: ['rice'] });
    await pass(1500);
    expect(shown()).toBe('Hello');
    expect(screen.getByText('rice')).toBeTruthy();
    expect(onFinished).not.toHaveBeenCalled();
    server.now = run({ status: 'done', text: 'Hello there' });
    await pass(1500);
    expect(onFinished).toHaveBeenCalledOnce();
    expect(shown()).toBe('');
    expect(screen.getByText('free')).toBeTruthy();
  });

  it('lets text flow in rather than jump', async () => {
    const { server } = setup(run());
    await pass(0);
    server.now = run({ text: 'x'.repeat(200) });
    await pass(650);
    expect(shown().length).toBeGreaterThan(5);
    expect(shown().length).toBeLessThan(200);
    await pass(1000);
    expect(shown()).toHaveLength(200);
  });

  it('stays quiet while hidden and asks at once on return', async () => {
    const { load, server } = setup(run());
    await pass(0);
    hidden = true;
    const before = load.mock.calls.length;
    await pass(5000);
    expect(load.mock.calls.length).toBe(before);
    server.now = run({ text: 'Back' });
    hidden = false;
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await pass(700);
    expect(shown()).toBe('Back');
  });

  it('keeps asking through a lost connection and says so', async () => {
    const { load, server } = setup(run());
    await pass(0);
    load.mockRejectedValue(new Error('offline'));
    await pass(8000);
    expect(screen.getByText(/No connection/)).toBeTruthy();
    load.mockImplementation(async () => server.now);
    server.now = run({ text: 'Here' });
    await pass(6000);
    expect(shown()).toBe('Here');
    expect(screen.queryByText(/No connection/)).toBeNull();
  });

  it('shows a failure with a retry, and ignores an answer that is already in the chat', async () => {
    const { retry } = setup(run({ status: 'failed', canRetry: true }));
    await pass(0);
    expect(screen.getByText('free')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await pass(0);
    expect(retry).toHaveBeenCalledOnce();
    expect(screen.getByText('busy')).toBeTruthy();
    cleanup();
    setup(run({ status: 'done', text: 'old' }));
    await pass(0);
    expect(shown()).toBe('');
  });
});
