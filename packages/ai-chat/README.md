# @onlytools/ai-chat

One way to talk to AI in every Only Tools app:

- the answer **streams in** as the model writes it;
- the work runs **in the background**: closing the page does not stop it, and the answer waits in the chat;
- coming back mid-answer picks it up where it is, on any device;
- Stop, Try again, a hint that the page may be closed, and a note when the connection is lost;
- a push when the answer is ready and nobody is looking (the app sends it).

## How it works

`POST message` saves the question, stores a small *run* item in the app's own DynamoDB table and invokes the app's own
Lambda asynchronously. That worker streams from Bedrock and writes the text so far to the run about twice a second.
The page polls the run every 0.5 s while it is visible and reveals the text smoothly. There are no new AWS resources,
no open connections and no fixed cost: an answer is a few dozen small DynamoDB requests.

One conversation (`owner` + `channel`) has at most one answer in the making. Runs expire after a day; the finished
answer lives in the app's own chat.

| Import | What |
|---|---|
| `@onlytools/ai-chat/server` | `createAiRuns`, `DynamoRunStore`, `MemoryRunStore` (tests, dev server), `converse` (one Bedrock call, streamed) |
| `@onlytools/ai-chat/react` | `useAiRun`, `AiAnswer`, `AiStopButton`, `useStickToBottom` |
| `@onlytools/ai-chat/ai-chat.css` | the look; colours come from `--ai-*` variables |

## Adding it to an app

Server:

```ts
const runs = createAiRuns({
  store: new DynamoRunStore({ client, table, key: (r) => ({ pk: `USER#${r.owner}`, sk: `AIRUN#${r.channel}` }) }),
  dispatch: (job) => invokeThisLambda(job), // InvocationType: 'Event'
  onUnseen: (run) => pushAnswerReady(run.owner),
});

// POST …/messages → 202
runs.start(ref, { input, requestId, before: async () => { await checkLimits(); await saveQuestion(); } });
// GET …/run, POST …/run/stop, POST …/run/retry
runs.current(ref); runs.stop(ref); runs.retry(ref);

// Lambda handler
if (isAiJob(event)) return runs.work(event, async (ctx) => {
  const { content } = await converse(bedrock, request, { signal: ctx.signal, onText: ctx.show });
  return { text, save: () => saveAnswer(text) };
});
```

Rules for the handler: pass `ctx.signal` on; `await ctx.record(...)` right after anything is changed for the person, so
that a crash never offers a retry that would do it twice; write the answer to the chat in `save`, nowhere else.

Page:

```tsx
const ai = useAiRun({ channel, load, stop, retry, onFinished: reloadChat });
<AiAnswer state={ai} locale={locale} steps={{ log_food: 'Записую…' }} />
{ai.busy ? <AiStopButton onStop={ai.stop} locale={locale} /> : <SendButton />}
```

After the POST call `ai.track(run)`.

Terraform: the Lambda needs `lambda:InvokeFunction` on itself, `bedrock:InvokeModelWithResponseStream` next to
`bedrock:InvokeModel`, and a timeout above `deadlineMs` (100 s).

## Models

The module does not choose a model, the app passes `modelId`. The rule for Only Tools is the cheap Chinese models on
Bedrock: DeepSeek V3.2 (`deepseek.v3.2`) for text, Qwen3 VL (`qwen.qwen3-vl-235b-a22b`) where photos are read.
`converse()` already deals with their habits: tool calls leaked into the text and visible reasoning are cut out.

## Releases

Apps install a branch of this repository that holds only the built package and is never changed after the release:

```json
"@onlytools/ai-chat": "github:EvgenKrava/only-tools-core#ai-chat-v1.0.0"
```

To release, raise `version` in `package.json`, merge, and run `scripts/release-ai-chat.sh` on `main`. Then change the
version in the apps.
