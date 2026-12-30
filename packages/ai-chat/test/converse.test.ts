import { describe, expect, it, vi } from 'vitest';
import { ConverseStreamCommand, type BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { converse, leakedCall, visiblePart } from '../src/server.ts';

const text = (t: string, i = 0) => ({ contentBlockDelta: { contentBlockIndex: i, delta: { text: t } } });
const client = (events: unknown[], plain?: unknown) => {
  const send = vi.fn(async (command: unknown) => {
    if (command instanceof ConverseStreamCommand) {
      if (events.length === 0) throw Object.assign(new Error('no streaming'), { name: 'ValidationException' });
      return { $metadata: {}, stream: (async function* () { yield* events; })() };
    }
    return plain;
  });
  return { send, client: { send } as unknown as Pick<BedrockRuntimeClient, 'send'> };
};
const input = (modelId: string) => ({ modelId, messages: [] });

describe('converse', () => {
  it('streams text and puts a tool call together', async () => {
    const seen: string[] = [];
    const { client: c } = client([
      text('Про'), text('шу'),
      { contentBlockStart: { contentBlockIndex: 1, start: { toolUse: { toolUseId: 't1', name: 'log' } } } },
      { contentBlockDelta: { contentBlockIndex: 1, delta: { toolUse: { input: '{"a":' } } } },
      { contentBlockDelta: { contentBlockIndex: 1, delta: { toolUse: { input: '1}' } } } },
      { messageStop: { stopReason: 'tool_use' } },
      { metadata: { usage: { inputTokens: 1, outputTokens: 2, totalTokens: 3 } } },
    ]);
    const res = await converse(c, input('a'), { onText: (t) => seen.push(t) });
    expect(seen).toEqual(['Про', 'Прошу']);
    expect(res).toMatchObject({
      stopReason: 'tool_use',
      usage: { outputTokens: 2 },
      content: [{ text: 'Прошу' }, { toolUse: { toolUseId: 't1', name: 'log', input: { a: 1 } } }],
    });
  });

  it('does not take a broken stream for an answer', async () => {
    await expect(converse(client([text('По')]).client, input('a'), { onText: () => undefined })).rejects.toThrow('ended early');
    const throttled = Object.assign(new Error('slow down'), { name: 'ThrottlingException' });
    await expect(
      converse(client([text('По'), { throttlingException: throttled }]).client, input('a'), { onText: () => undefined }),
    ).rejects.toThrow('slow down');
  });

  it('falls back to one piece for a model that cannot stream, and remembers it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { client: c, send } = client([], { $metadata: {}, stopReason: 'end_turn', output: { message: { content: [{ text: 'Все' }] } } });
    const onText = vi.fn();
    await converse(c, input('mute'), { onText });
    await converse(c, input('mute'), { onText });
    expect(onText).toHaveBeenLastCalledWith('Все');
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('hides reasoning and tool markup, also while they are half written', () => {
    expect(visiblePart('Ок <think>hmm')).toBe('Ок');
    expect(visiblePart('<think>hmm</think>Ок')).toBe('Ок');
    expect(visiblePart('Ок <｜DS')).toBe('Ок');
    expect(visiblePart('Ок <｜DSML｜call')).toBe('Ок');
    expect(visiblePart('5 < 6')).toBe('5 < 6');
    expect(leakedCall([{ text: 'x<｜DSML｜' }])).toBe(true);
  });
});
