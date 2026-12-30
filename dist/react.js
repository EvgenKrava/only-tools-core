import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isActive } from "./protocol.js";
export * from "./protocol.js";
const POLL_MS = 500;
const POLL_MAX_MS = 5_000;
/** Failed polls in a row before the person is told about the connection. */
const OFFLINE_AFTER = 3;
/** Text that has arrived is revealed over about this long, so that it flows instead of jumping. */
const REVEAL_MS = 500;
function useLatest(value) {
    const ref = useRef(value);
    useLayoutEffect(() => {
        ref.current = value;
    });
    return ref;
}
const commonLength = (a, b) => {
    let i = 0;
    while (i < a.length && a[i] === b[i])
        i++;
    return i;
};
/** Reveals `text` smoothly as it grows. A replaced text continues from where it still agrees. */
export function useFlowingText(text) {
    const [shown, setShown] = useState('');
    const state = useRef({ shown: '', last: 0 });
    useEffect(() => {
        const s = state.current;
        const put = (value) => {
            s.shown = value;
            setShown(value);
        };
        if (!text.startsWith(s.shown))
            put(text.slice(0, commonLength(text, s.shown)));
        if (s.shown === text)
            return;
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
            return put(text);
        const perMs = (text.length - s.shown.length) / REVEAL_MS;
        let exact = s.shown.length;
        let frame = requestAnimationFrame(function step(at) {
            const passed = s.last ? Math.min(100, at - s.last) : 16;
            s.last = at;
            exact = Math.min(text.length, exact + Math.max(perMs * passed, 0.5));
            let end = Math.floor(exact);
            // Never cut an emoji in half.
            if (/[\uD800-\uDBFF]/.test(text[end - 1] ?? ''))
                end = Math.min(text.length, end + 1);
            put(text.slice(0, end));
            if (end < text.length)
                frame = requestAnimationFrame(step);
            else
                s.last = 0;
        });
        return () => cancelAnimationFrame(frame);
    }, [text]);
    return shown;
}
/**
 * Follows a conversation's answer: also one that was started before the page was opened. It asks the server
 * only while the page is visible, and picks up where the answer is when the person comes back.
 */
export function useAiRun(options) {
    const { channel } = options;
    const latest = useLatest(options);
    const [state, setState] = useState({ channel, run: null });
    const [offline, setOffline] = useState(false);
    const run = state.channel === channel ? state.run : null;
    const put = useCallback((next) => setState({ channel, run: next }), [channel]);
    // Someone coming back finds the answer still flowing, or a failed one to repeat. Finished ones are in the chat.
    useEffect(() => {
        let live = true;
        latest.current.load().then((found) => {
            if (live && found && (isActive(found) || found.status === 'failed'))
                setState((now) => (now.channel === channel && now.run ? now : { channel, run: found }));
        }, () => undefined);
        return () => {
            live = false;
        };
    }, [channel, latest]);
    const active = run !== null && isActive(run);
    const id = run?.id;
    useEffect(() => {
        if (!active)
            return;
        let live = true;
        let timer;
        let failures = 0;
        let asking = false;
        const ask = async () => {
            if (asking || document.hidden)
                return;
            asking = true;
            try {
                const next = await latest.current.load();
                if (!live)
                    return;
                failures = 0;
                setOffline(false);
                if (next?.id === id)
                    put(next);
                else {
                    // Deleted or replaced from another device: the chat itself knows best.
                    await latest.current.onFinished();
                    if (live)
                        put(next && isActive(next) ? next : null);
                }
            }
            catch {
                failures += 1;
                if (live && failures >= OFFLINE_AFTER)
                    setOffline(true);
            }
            finally {
                asking = false;
                if (live)
                    timer = setTimeout(ask, Math.min(POLL_MAX_MS, POLL_MS * 2 ** failures));
            }
        };
        const back = () => {
            if (document.hidden)
                return;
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
        if (!settled)
            return;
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
export function useStickToBottom(end, ...changes) {
    const stuck = useRef(true);
    useEffect(() => {
        const look = () => {
            const top = end.current?.getBoundingClientRect().top;
            if (top !== undefined)
                stuck.current = top <= window.innerHeight + 80;
        };
        document.addEventListener('scroll', look, { capture: true, passive: true });
        return () => document.removeEventListener('scroll', look, { capture: true });
    }, [end]);
    useLayoutEffect(() => {
        if (stuck.current)
            end.current?.scrollIntoView({ block: 'end' });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [end, ...changes]);
    return useCallback(() => {
        stuck.current = true;
        end.current?.scrollIntoView({ block: 'end' });
    }, [end]);
}
const COPY = {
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
/** The answer in the making: thinking dots, the current step, flowing text, what was done, and errors. */
export function AiAnswer({ state: { run, text, offline, retry }, locale, steps, renderText, renderItems }) {
    const active = run !== null && isActive(run);
    const id = run?.id;
    const [slow, setSlow] = useState(false);
    useEffect(() => {
        setSlow(false);
        if (!active)
            return;
        const timer = setTimeout(() => setSlow(true), LEAVE_HINT_MS);
        return () => clearTimeout(timer);
    }, [active, id]);
    if (!run)
        return null;
    const copy = COPY[locale];
    const doing = run.step ? (steps?.[run.step] ?? copy.thinking) : text ? null : copy.thinking;
    const hint = offline ? copy.offline : slow ? copy.leave : null;
    return (_jsxs("div", { className: "ai-answer", "aria-busy": active, children: [text && (_jsx("div", { className: active ? 'ai-bubble ai-bubble--live' : 'ai-bubble', children: renderText ? renderText(text) : text })), run.items.length > 0 && renderItems?.(run.items), active && doing && (_jsxs("div", { className: "ai-doing", role: "status", children: [_jsxs("span", { className: "ai-dots", "aria-hidden": "true", children: [_jsx("i", {}), _jsx("i", {}), _jsx("i", {})] }), doing] })), active && hint && _jsx("p", { className: "ai-hint", children: hint }), run.status === 'failed' && (_jsxs("div", { className: "ai-failed", role: "alert", children: [_jsx("span", { children: run.canRetry || run.items.length === 0 ? copy.failed : copy.partly }), run.canRetry && _jsx("button", { type: "button", className: "ai-retry", onClick: retry, children: copy.retry })] }))] }));
}
/** Takes the place of the send button while an answer is being written. */
export function AiStopButton({ onStop, locale }) {
    const [pressed, setPressed] = useState(false);
    return (_jsx("button", { type: "button", className: "ai-stop", "aria-label": COPY[locale].stop, disabled: pressed, onClick: () => {
            setPressed(true);
            onStop();
        }, children: _jsx("span", { "aria-hidden": "true" }) }));
}
