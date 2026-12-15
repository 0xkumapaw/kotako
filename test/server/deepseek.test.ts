import { describe, expect, it } from "bun:test";

import {
  DEEPSEEK_PRICES,
  DEEPSEEK_URL,
  DeepSeekError,
  askDeepSeek,
} from "../../src/server/deepseek.ts";
import type { Message } from "../../src/server/deepseek.ts";
import { costOf } from "../../src/server/mind/cost.ts";
import { FAKE_KEY, createFakeDeepSeek } from "../fake-deepseek-api.ts";

const MESSAGES: Message[] = [
  { content: "You are a whale.", role: "system" },
  { content: "hello", role: "user" },
];

const QUESTION = {
  maxTokens: 160,
  messages: MESSAGES,
  model: "deepseek-flash",
};

describe("asking DeepSeek one thing", () => {
  it("sends the question to the chat endpoint with the key, and asks for no thinking", async () => {
    const fake = createFakeDeepSeek();
    await askDeepSeek(fake.service, QUESTION);

    expect(fake.asked).toStrictEqual([
      {
        address: DEEPSEEK_URL,
        body: {
          max_tokens: 160,
          messages: MESSAGES.map((message) => ({ ...message })),
          model: "deepseek-flash",
          stream: false,
          thinking: { type: "disabled" },
        },
        shown: `Bearer ${FAKE_KEY}`,
      },
    ]);
  });

  it("takes the answer and what it used, past the empty lines sent ahead of it", async () => {
    const fake = createFakeDeepSeek([{ text: "ooo a small thing" }]);

    expect(await askDeepSeek(fake.service, QUESTION)).toStrictEqual({
      error: null,
      text: "ooo a small thing",
      usage: { cached: 40, input: 100, output: 20, reasoning: 0 },
    });
  });

  it("counts nothing it was not told, and nothing that is not a count", async () => {
    const untold = createFakeDeepSeek([{ text: "hm", usage: {} }]);

    const odd = createFakeDeepSeek([
      { text: "hm", usage: { completion_tokens: "many", prompt_tokens: -4 } },
    ]);

    const none = { cached: 0, input: 0, output: 0, reasoning: 0 };

    const { usage: untoldUsage } = await askDeepSeek(untold.service, QUESTION);
    const { usage: oddUsage } = await askDeepSeek(odd.service, QUESTION);

    expect(untoldUsage).toStrictEqual(none);
    expect(oddUsage).toStrictEqual(none);
  });

  it("says why an answer that did not simply end cannot be used", async () => {
    const reasons = ["length", "content_filter", "tool_calls"] as const;

    const errors = await Promise.all(
      reasons.map(async (finish) => {
        const fake = createFakeDeepSeek([{ finish, text: "half a li" }]);

        const { error } = await askDeepSeek(fake.service, QUESTION);

        return error;
      })
    );

    expect(errors).toStrictEqual([
      "The answer was cut short.",
      "The answer was held back.",
      'The answer stopped at "tool_calls".',
    ]);
  });

  it("has an empty answer where the model said nothing", async () => {
    const fake = createFakeDeepSeek([{ text: null }]);

    const { text } = await askDeepSeek(fake.service, QUESTION);

    expect(text).toBe("");
  });

  it("throws what DeepSeek said when it turns the request down", async () => {
    const fake = createFakeDeepSeek([
      { raw: '{"error":{"message":"Insufficient Balance"}}', status: 402 },
    ]);

    const asking = askDeepSeek(fake.service, QUESTION);

    await expect(asking).rejects.toBeInstanceOf(DeepSeekError);
    await expect(asking).rejects.toMatchObject({
      message:
        'DeepSeek answered 402: {"error":{"message":"Insufficient Balance"}}',
      name: "DeepSeekError",
      status: 402,
    });
  });

  it("throws when what comes back cannot be read as an answer", async () => {
    const notJson = createFakeDeepSeek([{ raw: "<html>gateway</html>" }]);
    const noChoice = createFakeDeepSeek([{ raw: '{"choices":[]}' }]);

    const unreadable = {
      message: "DeepSeek's answer was not one that could be read.",
    };

    await expect(askDeepSeek(notJson.service, QUESTION)).rejects.toMatchObject(
      unreadable
    );
    await expect(askDeepSeek(noChoice.service, QUESTION)).rejects.toMatchObject(
      unreadable
    );
  });
});

describe("what DeepSeek's models cost", () => {
  it("has a price for the two it offers, and counts the cache as cheaper", () => {
    const usage = {
      cached: 600_000,
      input: 1_000_000,
      output: 100_000,
      reasoning: 0,
    };

    const flash = DEEPSEEK_PRICES.get("deepseek-flash");
    const pro = DEEPSEEK_PRICES.get("deepseek-v4-pro");

    expect([...DEEPSEEK_PRICES.keys()]).toStrictEqual([
      "deepseek-flash",
      "deepseek-v4-pro",
    ]);
    expect(flash && costOf(usage, flash)).toBeCloseTo(0.2436);
    expect(pro && costOf(usage, pro)).toBeCloseTo(0.9504);
  });
});
