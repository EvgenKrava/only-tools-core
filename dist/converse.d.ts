import { type BedrockRuntimeClient, type ContentBlock, type ConverseCommandInput, type TokenUsage } from '@aws-sdk/client-bedrock-runtime';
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
/** Whether the model wrote a tool call as text, so nothing was really called. */
export declare const leakedCall: (content: readonly ContentBlock[]) => boolean;
/** The part of a model's text that is meant for the person. */
export declare const visibleText: (text: string) => string;
/** The same for an unfinished text: also holds back an end that may turn out to be markup. */
export declare const visiblePart: (text: string) => string;
/** One model call. Streams when `onText` is given and the model can; otherwise the text arrives at once. */
export declare function converse(client: Pick<BedrockRuntimeClient, 'send'>, input: ConverseCommandInput, options?: ConverseOptions): Promise<ConverseResult>;
