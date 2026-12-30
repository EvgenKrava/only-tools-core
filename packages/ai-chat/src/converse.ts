import {
  ConverseCommand,
  ConverseStreamCommand,
  type BedrockRuntimeClient,
  type ContentBlock,
  type ConverseCommandInput,
  type TokenUsage,
} from '@aws-sdk/client-bedrock-runtime';

export type ConverseResult = {
  content: ContentBlock[];
  stopReason: string | undefined;
  usage: TokenUsage | undefined;
  requestId: string | undefined;
};
export type ConverseOptions = {
  signal?: AbortSignal;
  /** Receives the whole visible text so far. Without it the answer comes in one piece. */
  onText?: (text: string) => void;
};

/** DeepSeek at times writes its own tool-call markup into the text; everything from it on is not for people. */
const LEAKED_CALL = /<[｜|]DSML[\s\S]*$/;
const THINKING = /<think>[\s\S]*?(<\/think>|$)/g;

/** Whether the model wrote a tool call as text, so nothing was really called. */
export const leakedCall = (content: readonly ContentBlock[]): boolean =>
  !content.some((b) => b.toolUse) && content.some((b) => b.text !== undefined && LEAKED_CALL.test(b.text));

/** The part of a model's text that is meant for the person. */
export const visibleText = (text: string): string => text.replace(THINKING, '').replace(LEAKED_CALL, '').trim();

/** The same for an unfinished text: also holds back an end that may turn out to be markup. */
export const visiblePart = (text: string): string => visibleText(text.replace(/<[^\s<>]{0,12}$/, ''));

type Json = NonNullable<ContentBlock.ToolUseMember['toolUse']['input']>;
type Part = { text: string } | { id: string; name: string; json: string };

function parseInput(json: string): Json {
  if (!json.trim()) return {};
  try {
    return JSON.parse(json) as Json;
  } catch {
    // The tool's own validation turns this down and lets the model try again.
    return {};
  }
}

async function stream(
  client: Pick<BedrockRuntimeClient, 'send'>,
  input: ConverseCommandInput,
  { signal, onText }: ConverseOptions,
): Promise<ConverseResult> {
  const res = await client.send(new ConverseStreamCommand(input), { abortSignal: signal });
  const parts = new Map<number, Part>();
  let stopReason: string | undefined;
  let usage: TokenUsage | undefined;
  for await (const event of res.stream ?? []) {
    signal?.throwIfAborted();
    const start = event.contentBlockStart;
    if (start?.start?.toolUse) {
      const { toolUseId = '', name = '' } = start.start.toolUse;
      parts.set(start.contentBlockIndex ?? parts.size, { id: toolUseId, name, json: '' });
    }
    const delta = event.contentBlockDelta;
    if (delta?.delta) {
      const at = delta.contentBlockIndex ?? 0;
      const part = parts.get(at);
      if (delta.delta.text !== undefined) {
        if (part && 'text' in part) part.text += delta.delta.text;
        else if (!part) parts.set(at, { text: delta.delta.text });
        onText?.(visiblePart([...parts.values()].flatMap((p) => ('text' in p ? [p.text] : [])).join('\n')));
      } else if (delta.delta.toolUse && part && 'json' in part) {
        part.json += delta.delta.toolUse.input ?? '';
      }
    }
    stopReason = event.messageStop?.stopReason ?? stopReason;
    usage = event.metadata?.usage ?? usage;
    const failure =
      event.internalServerException ??
      event.modelStreamErrorException ??
      event.serviceUnavailableException ??
      event.throttlingException ??
      event.validationException;
    if (failure) throw failure;
  }
  // A connection that broke off must not pass for a complete answer.
  if (!stopReason) throw new Error('the model stream ended early');
  const content = [...parts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, p]): ContentBlock =>
      'text' in p ? { text: p.text } : { toolUse: { toolUseId: p.id, name: p.name, input: parseInput(p.json) } },
    );
  return { content, stopReason, usage, requestId: res.$metadata?.requestId };
}

/** Models that turned streaming down, so it is not tried again in this process. */
const noStreaming = new Set<string>();

/** One model call. Streams when `onText` is given and the model can; otherwise the text arrives at once. */
export async function converse(
  client: Pick<BedrockRuntimeClient, 'send'>,
  input: ConverseCommandInput,
  options: ConverseOptions = {},
): Promise<ConverseResult> {
  const model = input.modelId ?? '';
  let refused = false;
  if (options.onText && !noStreaming.has(model)) {
    try {
      return await stream(client, input, options);
    } catch (err) {
      if ((err as { name?: string }).name !== 'ValidationException') throw err;
      refused = true;
    }
  }
  const res = await client.send(new ConverseCommand(input), { abortSignal: options.signal });
  if (refused) {
    noStreaming.add(model);
    console.warn('model does not stream this request, answering in one piece', model);
  }
  const content = res.output?.message?.content ?? [];
  options.onText?.(visibleText(content.map((b) => b.text ?? '').join('\n')));
  return { content, stopReason: res.stopReason, usage: res.usage, requestId: res.$metadata?.requestId };
}
