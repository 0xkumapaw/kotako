import type { DeepSeek } from "../src/server/deepseek.ts";
import type { Json, JsonObject } from "../src/server/json.ts";
import { readRecord } from "../src/server/json.ts";

/**
 * A pretend DeepSeek, good enough to ask the whale's calf a thing and take
 * its answer, with nothing leaving the machine. It keeps a note of
 * everything it was asked.
 *
 * It only proves our own logic. It was written from DeepSeek's docs, as the
 * code it stands in for DeepSeek to was, so it cannot show that DeepSeek
 * itself behaves like this.
 */

/** One request the pretend DeepSeek was sent. */
export interface Asked {
  address: string;
  /** What was shown to say who is asking. */
  shown: string | null;
  body: JsonObject;
}

/** How the pretend DeepSeek answers one request. */
export interface Reply {
  /** What the model said. Left out, it said nothing. */
  text?: string | null;
  /** Why it stopped. Left out, it simply ended. */
  finish?: string;
  /** The status it answers with. Left out, all is well. */
  status?: number;
  /** The whole of what is sent back, in place of an answer of the usual form. */
  raw?: string;
  /** What it counts. Left out, it counts a hundred read, forty from the cache, and twenty written. */
  usage?: Json;
}

export interface FakeDeepSeek {
  service: DeepSeek;
  /** Everything it was asked, oldest first. */
  asked: Asked[];
}

/** The key the pretend DeepSeek is asked with. */
export const FAKE_KEY = "sk-pretend";

const USUAL = {
  completion_tokens: 20,
  completion_tokens_details: { reasoning_tokens: 0 },
  prompt_cache_hit_tokens: 40,
  prompt_cache_miss_tokens: 60,
  prompt_tokens: 100,
  total_tokens: 120,
};

/**
 * A pretend DeepSeek that gives each of the replies in turn, and the last
 * of them from then on.
 */
export const createFakeDeepSeek = (
  replies: readonly Reply[] = [{ text: "hello small thing" }]
): FakeDeepSeek => {
  const asked: Asked[] = [];

  const ask: DeepSeek["ask"] = (url, init) => {
    asked.push({
      address: url,
      body: readRecord(String(init.body)) ?? {},
      shown: new Headers(init.headers).get("authorization"),
    });

    const reply = replies[Math.min(asked.length, replies.length) - 1] ?? {};
    const status = reply.status ?? 200;

    // While an answer is waited for, DeepSeek sends empty lines ahead of it.
    const body =
      reply.raw ??
      `\n\n${JSON.stringify({
        choices: [
          {
            finish_reason: reply.finish ?? "stop",
            index: 0,
            message: { content: reply.text ?? null, role: "assistant" },
          },
        ],
        id: "pretend",
        model: "deepseek-flash",
        object: "chat.completion",
        usage: reply.usage ?? USUAL,
      })}`;

    return Promise.resolve(new Response(body, { status }));
  };

  return { asked, service: { ask, key: FAKE_KEY } };
};
