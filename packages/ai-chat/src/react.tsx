import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { isActive, type AiRunView } from './protocol.ts';

export * from './protocol.ts';

const POLL_MS = 500;
const POLL_MAX_MS = 5_000;
/** Failed polls in a row before the person is told about the connection. */
const OFFLINE_AFTER = 3;
/** Text that has arrived is revealed over about this long, so that it flows instead of jumping. */
const REVEAL_MS = 500;

function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

const commonLength = (a: string, b: string) => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return i;
};

/** Reveals `text` smoothly as it grows. A replaced text continues from where it still agrees. */
export function useFlowingText(text: string): string {
  const [shown, setShown] = useState('');
  const state = useRef({ shown: '', last: 0 });
  useEffect(() => {
    const s = state.current;
    const put = (value: string) => {
      s.shown = value;
      setShown(value);
    };
    if (!text.startsWith(s.shown)) put(text.slice(0, commonLength(text, s.shown)));
    if (s.shown === text) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return put(text);
    const perMs = (text.length - s.shown.length) / REVEAL_MS;
    let exact = s.shown.length;
    let frame = requestAnimationFrame(function step(at) {
      const passed = s.last ? Math.min(100, at - s.last) : 16;
      s.last = at;
      exact = Math.min(text.length, exact + Math.max(perMs * passed, 0.5));
      let end = Math.floor(exact);
      // Never cut an emoji in half.
      if (/[\uD800-\uDBFF]/.test(text[end - 1] ?? '')) end = Math.min(text.length, end + 1);
      put(text.slice(0, end));
      if (end < text.length) frame = requestAnimationFrame(step);
      else s.last = 0;
    });
    return () => cancelAnimationFrame(frame);
  }, [text]);
  return shown;
}

export type UseAiRunOptions<Item> = {
  /** Identifies the conversation; a new value starts over. */
  channel: string;
  /** GET of the conversation's current run. */
  load: () => Promise<AiRunView<Item> | null>;
  stop: () => Promise<unknown>;
  retry: () => Promise<AiRunView<Item>>;
  /** Reloads the app's chat. The live answer stays on screen until this resolves, so nothing blinks. */
  onFinished: () => Promise<unknown> | void;
};

export type AiRunState<Item> = {
  /** The answer in the making, or a failed one; null when there is nothing to show. */
  run: AiRunView<Item> | null;
  /** The text to show now: it flows in smoothly. */
  text: string;
  /** No new message may be sent. */
  busy: boolean;
  /** The connection is down; the answer is still being written. */
  offline: boolean;
  /** Follows the run a POST has just started. */
  track: (run: AiRunView<Item>) => void;
  stop: () => void;
  retry: () => void;
};

/**
 * Follows a conversation's answer: also one that was started before the page was opened. It asks the server
 * only while the page is visible, and picks up where the answer is when the person comes back.
 */
export function useAiRun<Item = unknown>(options: UseAiRunOptions<Item>): AiRunState<Item> {
  const { channel } = options;
  const latest = useLatest(options);
  const [state, setState] = useState<{ channel: string; run: AiRunView<Item> | null }>({ channel, run: null });
  const [offline, setOffline] = useState(false);
  const run = state.channel === channel ? state.run : null;
  const put = useCallback((next: AiRunView<Item> | null) => setState({ channel, run: next }), [channel]);

  // Someone coming back finds the answer still flowing, or a failed one to repeat. Finished ones are in the chat.
  useEffect(() => {
    let live = true;
    latest.current.load().then(
      (found) => {
        if (live && found && (isActive(found) || found.status === 'failed'))
          setState((now) => (now.channel === channel && now.run ? now : { channel, run: found }));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [channel, latest]);

  const active = run !== null && isActive(run);
  const id = run?.id;
  useEffect(() => {
    if (!active) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let asking = false;
    const ask = async () => {
      if (asking || document.hidden) return;
      asking = true;
      try {
        const next = await latest.current.load();
        if (!live) return;
        failures = 0;
        setOffline(false);
        if (next?.id === id) put(next);
        else {
          // Deleted or replaced from another device: the chat itself knows best.
          await latest.current.onFinished();
          if (live) put(next && isActive(next) ? next : null);
        }
      } catch {
        failures += 1;
        if (live && failures >= OFFLINE_AFTER) setOffline(true);
      } finally {
        asking = false;
        if (live) timer = setTimeout(ask, Math.min(POLL_MAX_MS, POLL_MS * 2 ** failures));
      }
    };
    const back = () => {
      if (document.hidden) return;
      clearTimeout(timer);
      void ask();
    };
    timer = setTimeout(ask, POLL_MS);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    return () => {
      live = false;
      clearTimeout(timer);
      setOffline(false);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('online', back);
    };
  }, [active, id, latest, put]);

  const text = useFlowingText(run?.text ?? '');
  const settled = run !== null && (run.status === 'done' || run.status === 'stopped') && text === run.text;
  useEffect(() => {
    if (!settled) return;
    let live = true;
    void Promise.resolve(latest.current.onFinished())
      .catch(() => undefined)
      .then(() => live && setState((now) => (now.run?.id === id ? { channel, run: null } : now)));
    return () => {
      live = false;
    };
  }, [settled, id, channel, latest]);

  const stop = useCallback(() => void latest.current.stop().catch(() => undefined), [latest]);
  const retry = useCallback(() => {
    latest.current.retry().then(put, () => undefined);
  }, [latest, put]);

  return { run, text, busy: run !== null && run.status !== 'failed', offline, track: put, stop, retry };
}

/** Keeps the newest text in view while the person is at the bottom, and leaves them alone when they scrolled up. */
export function useStickToBottom(end: RefObject<HTMLElement | null>, ...changes: unknown[]): () => void {
  const stuck = useRef(true);
  useEffect(() => {
    const look = () => {
      const top = end.current?.getBoundingClientRect().top;
      if (top !== undefined) stuck.current = top <= window.innerHeight + 80;
    };
    document.addEventListener('scroll', look, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', look, { capture: true });
  }, [end]);
  useLayoutEffect(() => {
    if (stuck.current) end.current?.scrollIntoView({ block: 'end' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [end, ...changes]);
  return useCallback(() => {
    stuck.current = true;
    end.current?.scrollIntoView({ block: 'end' });
  }, [end]);
}

export type AiLocale = 'uk' | 'en' | 'ru';
const COPY: Record<AiLocale, Record<'thinking' | 'leave' | 'offline' | 'failed' | 'partly' | 'retry' | 'stop', string>> = {
  uk: {
    thinking: 'Думаю…',
    leave: 'Сторінку можна закрити, відповідь збережеться.',
    offline: 'Немає зв’язку. Відповідь пишеться далі, покажу її, щойно зв’язок повернеться.',
    failed: 'Не вдалося відповісти.',
    partly: 'Відповідь обірвалася, але зроблене збережено.',
    retry: 'Спробувати ще раз',
    stop: 'Зупинити відповідь',
  },
  en: {
    thinking: 'Thinking…',
    leave: 'You can close the page, the answer will be saved.',
    offline: 'No connection. The answer is still being written and will show up once you are back online.',
    failed: 'Could not answer.',
    partly: 'The answer broke off, but what was done is saved.',
    retry: 'Try again',
    stop: 'Stop the answer',
  },
  ru: {
    thinking: 'Думаю…',
    leave: 'Страницу можно закрыть, ответ сохранится.',
    offline: 'Нет связи. Ответ пишется дальше, покажу его, как только связь вернётся.',
    failed: 'Не получилось ответить.',
    partly: 'Ответ оборвался, но сделанное сохранено.',
    retry: 'Попробовать ещё раз',
    stop: 'Остановить ответ',
  },
};
/** When an answer takes this long, the person learns that they need not wait. */
const LEAVE_HINT_MS = 6_000;

export type AiAnswerProps<Item> = {
  state: Pick<AiRunState<Item>, 'run' | 'text' | 'offline' | 'retry'>;
  locale: AiLocale;
  /** Words for the steps the server reports. */
  steps?: Readonly<Record<string, string>>;
  /** How the app writes text; plain by default. */
  renderText?: (text: string) => ReactNode;
  renderItems?: (items: Item[]) => ReactNode;
};

/** The answer in the making: thinking dots, the current step, flowing text, what was done, and errors. */
export function AiAnswer<Item>({ state: { run, text, offline, retry }, locale, steps, renderText, renderItems }: AiAnswerProps<Item>) {
  const active = run !== null && isActive(run);
  const id = run?.id;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!active) return;
    const timer = setTimeout(() => setSlow(true), LEAVE_HINT_MS);
    return () => clearTimeout(timer);
  }, [active, id]);
  if (!run) return null;
  const copy = COPY[locale];
  const doing = run.step ? (steps?.[run.step] ?? copy.thinking) : text ? null : copy.thinking;
  const hint = offline ? copy.offline : slow ? copy.leave : null;
  return (
    <div className="ai-answer" aria-busy={active}>
      {text && (
        <div className={active ? 'ai-bubble ai-bubble--live' : 'ai-bubble'}>{renderText ? renderText(text) : text}</div>
      )}
      {run.items.length > 0 && renderItems?.(run.items)}
      {active && doing && (
        <div className="ai-doing" role="status">
          <span className="ai-dots" aria-hidden="true"><i /><i /><i /></span>
          {doing}
        </div>
      )}
      {active && hint && <p className="ai-hint">{hint}</p>}
      {run.status === 'failed' && (
        <div className="ai-failed" role="alert">
          <span>{run.canRetry || run.items.length === 0 ? copy.failed : copy.partly}</span>
          {run.canRetry && <button type="button" className="ai-retry" onClick={retry}>{copy.retry}</button>}
        </div>
      )}
    </div>
  );
}

/** Takes the place of the send button while an answer is being written. */
export function AiStopButton({ onStop, locale }: { onStop: () => void; locale: AiLocale }) {
  const [pressed, setPressed] = useState(false);
  return (
    <button
      type="button"
      className="ai-stop"
      aria-label={COPY[locale].stop}
      disabled={pressed}
      onClick={() => {
        setPressed(true);
        onStop();
      }}
    >
      <span aria-hidden="true" />
    </button>
  );
}
