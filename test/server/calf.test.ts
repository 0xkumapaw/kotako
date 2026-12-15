import { describe, expect, it } from "bun:test";

import { DEEPSEEK_PRICES } from "../../src/server/deepseek.ts";
import type { CalfSeen } from "../../src/server/jobs/calf.ts";
import {
  CALF_INSTRUCTIONS,
  CALF_THOUGHT_MAX,
  CALF_TOKENS,
  calfMessages,
  checkCalfTurn,
  createCalfMind,
  describeCalfSeen,
  fitCalfLine,
  parseCalfAction,
  tidyCalfLine,
} from "../../src/server/jobs/calf.ts";
import { TurnError } from "../../src/server/mind/mind.ts";
import type { Calf } from "../../src/world/calf.ts";
import {
  CALF_NAME,
  SONG_MAX_LENGTH,
  createCalf,
} from "../../src/world/calf.ts";
import { DAY_MS, HOUR, MINUTE, SECOND } from "../../src/world/clock.ts";
import { createFakeDeepSeek } from "../fake-deepseek-api.ts";
import { failureOf } from "./failure.ts";

const MODEL = "deepseek-flash";
const PRICE = { cached: 0.006, input: 0.3, output: 1.2, written: 0.3 };

/** Four in the morning on some day: the calf next sleeps at eight. */
const AT = DAY_MS * 20_000 + 4 * HOUR;

const SEEN: CalfSeen = {
  at: AT,
  calf: createCalf(AT),
  clock: "4:00 am",
  day: 12,
  kotako: null,
  last: null,
  news: [],
  phase: "night",
  talk: [],
  thoughts: [],
  weather: "surge",
};

/** What a turn is told, a line at a time. */
const linesOf = (seen: CalfSeen): string[] =>
  describeCalfSeen(seen).split("\n");

/** A calf that only lets through what is not foul. */
const moderate = (text: string): Promise<boolean> =>
  Promise.resolve(!text.includes("foul"));

describe("who the calf is told it is", () => {
  it("is a young whale by name, with a life of its own and no money in it", () => {
    expect(CALF_INSTRUCTIONS).toStartWith(
      `You are ${CALF_NAME}, a young whale`
    );
    expect(CALF_INSTRUCTIONS).toContain(
      `sing one line, in ${SONG_MAX_LENGTH} characters or fewer`
    );
    expect(CALF_INSTRUCTIONS).toContain("There is no money in the sea");
    expect(CALF_INSTRUCTIONS).toContain("You are an animal, not a helper.");
    expect(CALF_INSTRUCTIONS).toContain(
      "- edge: the edge of the reef. Down where the reef falls away"
    );
  });

  it("is told what it can do, how long each takes, and how to answer", () => {
    expect(CALF_INSTRUCTIONS).toContain(
      "- nurse: have milk, at your mother's side. 8 minutes."
    );
    expect(CALF_INSTRUCTIONS).toContain(
      "- wait: stay where you are for 1 to 10 minutes."
    );
    expect(CALF_INSTRUCTIONS).toContain(
      '{"thought": "what is on your mind, in your own words, under twenty words", "action": "one of the names above"}'
    );
    expect(CALF_INSTRUCTIONS).toContain("one of mother, edge, surface, deep");
  });
});

describe("what a turn of the calf's is told", () => {
  it("is the moment, where it is, how it is, and what it can do from there", () => {
    expect(linesOf(SEEN)).toStrictEqual([
      "Day 12, 4:00 am (night). The sea: surging. Next sleep in 4 hours.",
      "You are at your mother's side, with nothing on.",
      "Needs: belly 80, rest 80, company 80, curiosity 80, comfort 80. Mood: cheerful. Energy: full of beans.",
      "Here you can: nurse (ready now), nap (ready now).",
      "Swims from here: edge 80 seconds, surface 60 seconds, deep 2 minutes.",
      "You cannot see Tako from here.",
    ]);
  });

  it("says what Tako is up to when it can see, what it lately did, said, thought and heard", () => {
    const calf: Calf = {
      ...createCalf(AT),
      cooldowns: { peer: AT + 5 * MINUTE },
      doing: { endsAt: null, kind: "idle", startedAt: AT, water: "edge" },
    };

    const lines = linesOf({
      ...SEEN,
      calf,
      kotako: "Pottering about at the Drop-off",
      last: "peer: Peering at the reef from the edge.",
      news: ["You had a long look at the reef from the edge."],
      talk: ["Tako wrote: “oi”", "You sang: “what”"],
      thoughts: ["that thing has too many arms"],
    });

    expect(lines.slice(3, 6)).toStrictEqual([
      "Here you can: peer (ready in 5 minutes).",
      "Swims from here: mother 80 seconds, surface 2 minutes, deep 60 seconds.",
      "On top of the reef you can see Tako: Pottering about at the Drop-off.",
    ]);
    expect(lines.slice(6)).toStrictEqual([
      "The last thing you tried: peer: Peering at the reef from the edge.",
      "What you and Tako last said to each other:",
      "- Tako wrote: “oi”",
      "- You sang: “what”",
      "Lately you thought:",
      "- that thing has too many arms",
      "Since your last turn:",
      "- You had a long look at the reef from the edge.",
    ]);
  });

  it("says what it is in the middle of, and offers nothing to do meanwhile", () => {
    const swimming = linesOf({
      ...SEEN,
      calf: {
        ...createCalf(AT),
        doing: {
          endsAt: AT + 40 * SECOND,
          kind: "swimming",
          startedAt: AT,
          to: "surface",
          water: "mother",
        },
      },
    });

    const nursing = linesOf({
      ...SEEN,
      calf: {
        ...createCalf(AT),
        doing: {
          endsAt: AT + 3 * MINUTE,
          kind: "nurse",
          startedAt: AT,
          water: "mother",
        },
      },
    });

    expect(swimming[1]).toBe(
      "You are swimming to the top of the water, and will be there in 40 seconds."
    );
    expect(nursing[1]).toBe(
      "You are at your mother's side, in the middle of something (nurse) for another 3 minutes. Until then you can only sing or carry_on."
    );
    expect(swimming).toHaveLength(4);
    expect(nursing[3]).toBe("You cannot see Tako from here.");
  });

  it("can do something else in the middle of a wait, and is told so", () => {
    const waiting = linesOf({
      ...SEEN,
      calf: {
        ...createCalf(AT),
        doing: {
          endsAt: AT + 2 * MINUTE,
          kind: "waiting",
          startedAt: AT,
          water: "deep",
        },
      },
    });

    expect(waiting[1]).toBe(
      "You are at the deep, waiting about for another 2 minutes. You can do something else if you like."
    );
    expect(waiting[3]).toBe("Here you can: dive (ready now).");
  });

  it("is shown who it is, and then the turn", () => {
    expect(calfMessages(SEEN)).toStrictEqual([
      { content: CALF_INSTRUCTIONS, role: "system" },
      { content: describeCalfSeen(SEEN), role: "user" },
    ]);
  });
});

describe("what the calf asked to do", () => {
  it("is one of the things it can do, by name", () => {
    expect(parseCalfAction({ action: "nurse" })).toStrictEqual({
      action: { type: "nurse" },
      problem: null,
    });
    expect(parseCalfAction({ action: "carry_on" }).action).toStrictEqual({
      type: "carry_on",
    });
    expect(
      parseCalfAction({ action: "swim_to", water: "deep" }).action
    ).toStrictEqual({
      type: "swim_to",
      water: "deep",
    });
    expect(
      parseCalfAction({ action: "sing", text: " la\nla " }).action
    ).toStrictEqual({
      text: "la la",
      type: "sing",
    });
  });

  it("waits for as long as it says, or for a few minutes if it does not say", () => {
    expect(
      parseCalfAction({ action: "wait", minutes: 6 }).action
    ).toStrictEqual({
      minutes: 6,
      type: "wait",
    });
    expect(parseCalfAction({ action: "wait" }).action).toStrictEqual({
      minutes: 3,
      type: "wait",
    });
  });

  it("is nothing, with the reason, when it cannot be made out", () => {
    expect(parseCalfAction({ thought: "hm" })).toStrictEqual({
      action: null,
      problem: 'Your answer had no "action" in it. Nothing was done.',
    });
    expect(parseCalfAction({ action: "swim_to", water: "den" }).problem).toBe(
      'swim_to needs a "water": one of mother, edge, surface, deep. Nothing was done.'
    );
    expect(parseCalfAction({ action: "sing", text: "  " }).problem).toBe(
      'sing needs a "text" to sing. Nothing was sung.'
    );
    expect(parseCalfAction({ action: "fly" }).problem).toBe(
      'There is no such thing to do as "fly". Nothing was done.'
    );
  });
});

describe("a line of the calf's that is kept", () => {
  it("is one line, without the marks a model may put round it", () => {
    expect(tidyCalfLine("  i am\nvery big  ")).toBe("i am very big");
    expect(tidyCalfLine("“i am very big”")).toBe("i am very big");
    expect(tidyCalfLine('"i am very big"')).toBe("i am very big");
  });

  it("is cut at a word when it runs long", () => {
    const line = tidyCalfLine("big ".repeat(80));

    expect(line?.length).toBeLessThanOrEqual(SONG_MAX_LENGTH);
    expect(line).toEndWith("…");
  });

  it("is not kept if it is empty, or holds what a post could not", () => {
    expect(tidyCalfLine("   ")).toBeNull();
    expect(tidyCalfLine("go and look at www.example.org")).toBeNull();
    expect(tidyCalfLine("buy $WHALE")).toBeNull();
  });

  it("is checked as Kotako's own words are", async () => {
    expect(await fitCalfLine("i am very big", moderate)).toBe("i am very big");
    expect(await fitCalfLine("something foul", moderate)).toBeNull();
    expect(await fitCalfLine(null, moderate)).toBeNull();
  });
});

describe("a turn of the calf's, once its words are checked", () => {
  it("keeps a thought that is fit, and whatever it chose to do", async () => {
    expect(
      await checkCalfTurn(
        {
          action: { type: "play" },
          problem: null,
          spend: null,
          thought: "splash",
        },
        moderate
      )
    ).toStrictEqual({
      action: { type: "play" },
      problem: null,
      thought: "splash",
    });
  });

  it("drops a thought that is not, and goes on with the turn", async () => {
    const checked = await checkCalfTurn(
      { action: null, problem: "No.", spend: null, thought: "a foul one" },
      moderate
    );

    expect(checked).toStrictEqual({
      action: null,
      problem: "No.",
      thought: null,
    });
  });

  it("sings a line tidied, and nothing at all where the line will not do", async () => {
    const sung = await checkCalfTurn(
      {
        action: { text: '"you are SO small"', type: "sing" },
        problem: null,
        spend: null,
        thought: null,
      },
      moderate
    );

    const foul = await checkCalfTurn(
      {
        action: { text: "something foul", type: "sing" },
        problem: null,
        spend: null,
        thought: "hm",
      },
      moderate
    );

    expect(sung.action).toStrictEqual({
      text: "you are SO small",
      type: "sing",
    });
    expect(foul).toStrictEqual({
      action: null,
      problem: "What you went to sing came out as nothing. Nothing was sung.",
      thought: "hm",
    });
  });
});

describe("giving the calf a turn", () => {
  it("asks DeepSeek once, with a little room, and gives back the turn and its cost", async () => {
    const fake = createFakeDeepSeek([
      {
        text: '```json\n{"thought": "  the small one is\\nup  ", "action": "swim_to", "water": "edge"}\n```',
      },
    ]);

    const mind = createCalfMind({
      model: MODEL,
      price: PRICE,
      service: fake.service,
    });

    const turn = await mind(SEEN);

    expect(fake.asked).toHaveLength(1);
    expect(fake.asked[0]?.body).toMatchObject({
      max_tokens: CALF_TOKENS,
      model: MODEL,
    });
    expect(turn.thought).toBe("the small one is up");
    expect(turn.action).toStrictEqual({ type: "swim_to", water: "edge" });
    expect(turn.spend).toStrictEqual({
      // Sixty read, forty from the cache and twenty written.
      dollars: (60 * 0.3 + 40 * 0.006 + 20 * 1.2) / 1_000_000,
      model: MODEL,
      usage: { cached: 40, input: 100, output: 20, reasoning: 0 },
    });
  });

  it("has no thought where none was given, and cuts a long one short", async () => {
    const fake = createFakeDeepSeek([
      { text: '{"action": "nap"}' },
      { text: `{"thought": "${"big ".repeat(80)}", "action": "nap"}` },
    ]);

    const mind = createCalfMind({
      model: MODEL,
      price: PRICE,
      service: fake.service,
    });

    const quiet = await mind(SEEN);
    const long = await mind(SEEN);

    expect(quiet.thought).toBeNull();
    expect(quiet.problem).toBeNull();
    expect(long.thought?.length).toBeLessThanOrEqual(CALF_THOUGHT_MAX);
  });

  it("fails with what was spent when the answer cannot be used", async () => {
    const fake = createFakeDeepSeek([
      { finish: "length", text: '{"thought": "i am ve' },
      { text: "i am a whale and i do as i like" },
    ]);

    const mind = createCalfMind({
      model: MODEL,
      price: PRICE,
      service: fake.service,
    });

    const cut = await failureOf(mind(SEEN));
    const unread = await failureOf(mind(SEEN));

    expect(cut).toBeInstanceOf(TurnError);
    expect(cut.message).toBe("The answer was cut short.");
    expect(cut.spend?.usage.output).toBe(20);
    expect(unread.message).toBe(
      "The calf's answer was not one that could be read: i am a whale and i do as i like"
    );
    expect(unread.spend?.usage.output).toBe(20);
  });

  it("is priced for the model the reef names", () => {
    expect(DEEPSEEK_PRICES.get(MODEL)).toStrictEqual(PRICE);
  });
});
