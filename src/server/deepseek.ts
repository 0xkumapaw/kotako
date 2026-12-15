import type { Json } from "./json.ts";
import { isList, isNumber, isText, readRecord } from "./json.ts";
import type { Price, Usage } from "./mind/cost.ts";
import { clip } from "./text.ts";
import type { Ask } from "./x-api.ts";

/**
 * As much of DeepSeek's API as the reef uses: one question to a model, and
 * its one answer. The whale's calf thinks with it, and nothing else does.
 *
 * It is one request to the chat completions endpoint, written out with no
 * library. The request and the answer were read from DeepSeek's docs on
 * 2026-12-10, and what comes back is read as JSON and taken a field at a
 * time. No test here calls DeepSeek, so the first answer of a running calf
 * is the first time these meet the service itself.
 */

export const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";

/**
 * What DeepSeek's models cost, in US dollars for a million tokens, read from
 * its pricing page on 2026-12-10. DeepSeek charges half of this outside its
 * busy hours, which are a few hours of each weekday. The whole price is
 * counted at every hour, so that what is counted is never less than what
 * was spent. It charges nothing more for what it puts in its cache, so that
 * costs what any input does.
 */
export const DEEPSEEK_PRICES: ReadonlyMap<string, Price> = new Map([
  ["deepseek-flash", { cached: 0.006, input: 0.3, output: 1.2, written: 0.3 }],
  [
    "deepseek-v4-pro",
    { cached: 0.044, input: 1.32, output: 3.96, written: 1.32 },
  ],
]);

/** The key DeepSeek is asked with, and the way it is asked. */
export interface DeepSeek {
  key: string;
  ask: Ask;
}

/** One thing said in a conversation, and who said it. */
export interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface DeepSeekQuestion {
  model: string;
  /** The instructions first, and then what has been said, oldest first. */
  messages: readonly Message[];
  /** The most the answer may run to, in tokens. */
  maxTokens: number;
  signal?: AbortSignal;
}

export interface DeepSeekAnswer {
  /** The answer. Empty if there was none. */
  text: string;
  /** Why there is no answer to use, or null if there is one. */
  error: string | null;
  usage: Usage;
}

/** DeepSeek turned a request down, or what it sent back made no sense. */
export class DeepSeekError extends Error {
  /** The status DeepSeek answered with. */
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "DeepSeekError";
    this.status = status;
  }
}

/** How much of what DeepSeek said went wrong is kept. */
const WHY_MAX = 200;

/** Why an answer that did not simply end cannot be used. */
const WHY_NOT: ReadonlyMap<string, string> = new Map([
  ["aborted", "The answer was broken off."],
  ["content_filter", "The answer was held back."],
  ["insufficient_system_resource", "DeepSeek had no room to answer."],
  ["length", "The answer was cut short."],
]);

const count = (value: Json | undefined): number =>
  isNumber(value) && Number.isFinite(value) ? Math.max(0, value) : 0;

/**
 * DeepSeek's counts as usage. Its count of what was read includes what came
 * from its cache, and its count of what was written includes the thinking.
 */
const toUsage = (counted: Json | undefined): Usage => {
  const fields = readRecord(counted) ?? {};
  const details = readRecord(fields.completion_tokens_details) ?? {};

  return {
    cached: count(fields.prompt_cache_hit_tokens),
    input: count(fields.prompt_tokens),
    output: count(fields.completion_tokens),
    reasoning: count(details.reasoning_tokens),
  };
};

/**
 * Asks a model one thing and takes its one answer. It throws a
 * `DeepSeekError` if DeepSeek turns the request down or sends back something
 * that cannot be read, and whatever `ask` throws if DeepSeek cannot be
 * reached at all.
 */
export const askDeepSeek = async (
  { ask, key }: DeepSeek,
  question: DeepSeekQuestion
): Promise<DeepSeekAnswer> => {
  const response = await ask(DEEPSEEK_URL, {
    body: JSON.stringify({
      max_tokens: question.maxTokens,
      messages: question.messages,
      model: question.model,
      stream: false,
      // A line or two needs no thinking over, and thinking is paid for.
      thinking: { type: "disabled" },
    }),
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    method: "POST",
    signal: question.signal,
  });

  // While an answer is waited for, DeepSeek sends empty lines ahead of it,
  // which reading the whole of it as JSON takes no notice of.
  const said = await response.text();

  if (!response.ok) {
    throw new DeepSeekError(
      `DeepSeek answered ${response.status}: ${clip(said, WHY_MAX)}`,
      response.status
    );
  }

  const fields = readRecord(said);
  const choices = fields === null ? undefined : fields.choices;
  const first = isList(choices) ? readRecord(choices[0]) : null;

  if (fields === null || first === null) {
    throw new DeepSeekError(
      "DeepSeek's answer was not one that could be read.",
      response.status
    );
  }

  const message = readRecord(first.message) ?? {};
  const stopped = isText(first.finish_reason) ? first.finish_reason : "";

  return {
    error:
      stopped === "stop"
        ? null
        : (WHY_NOT.get(stopped) ?? `The answer stopped at "${stopped}".`),
    text: isText(message.content) ? message.content : "",
    usage: toUsage(fields.usage),
  };
};
