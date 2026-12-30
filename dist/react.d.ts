import { type ReactNode, type RefObject } from 'react';
import { type AiRunView } from './protocol.ts';
export * from './protocol.ts';
/** Reveals `text` smoothly as it grows. A replaced text continues from where it still agrees. */
export declare function useFlowingText(text: string): string;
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
export declare function useAiRun<Item = unknown>(options: UseAiRunOptions<Item>): AiRunState<Item>;
/** Keeps the newest text in view while the person is at the bottom, and leaves them alone when they scrolled up. */
export declare function useStickToBottom(end: RefObject<HTMLElement | null>, ...changes: unknown[]): () => void;
export type AiLocale = 'uk' | 'en' | 'ru';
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
export declare function AiAnswer<Item>({ state: { run, text, offline, retry }, locale, steps, renderText, renderItems }: AiAnswerProps<Item>): import("react").JSX.Element | null;
/** Takes the place of the send button while an answer is being written. */
export declare function AiStopButton({ onStop, locale }: {
    onStop: () => void;
    locale: AiLocale;
}): import("react").JSX.Element;
