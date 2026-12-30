/** What an app's API returns about an answer that is being written, and what the browser polls. */
export type AiRunStatus = 'queued' | 'running' | 'done' | 'stopped' | 'failed';

export type AiRunView<Item = unknown> = {
  id: string;
  status: AiRunStatus;
  /** The answer so far. It normally grows, but the server may replace it. */
  text: string;
  /** What the assistant is busy with, as a key the app turns into words; null while it thinks or writes. */
  step: string | null;
  /** Things already done for the person, such as saved records. */
  items: Item[];
  /** Whether a failed answer may be asked again. False once something was changed, so nothing doubles. */
  canRetry: boolean;
  startedAt: string;
};

export const isActive = (run: Pick<AiRunView, 'status'>): boolean =>
  run.status === 'queued' || run.status === 'running';
