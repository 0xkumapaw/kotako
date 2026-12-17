import { describe, expect, it } from "bun:test";

import {
  FISH_EACH,
  answerAsk,
  describeDoings,
  isWords,
  newsOfGlass,
  readAsk,
} from "../../src/server/fishes.ts";
import type { Reef, Seat } from "../../src/server/fishes.ts";
import type { Json } from "../../src/server/json.ts";
import {
  ASK_MESSAGE,
  FISH_MOST,
  GESTURE_REST_MS,
  HIGHEST,
  RISE_SPEED,
  STEERS_MOST,
  STEERS_WINDOW_MS,
  SWIM_REST_MS,
  besideKotako,
} from "../../src/world/fish.ts";
import type { VisitorFish } from "../../src/world/fish.ts";

const KOTAKO = { x: 400, y: 300 };

const SEAT: Seat = {
  fish: null,
  gesturedAt: 0,
  holder: null,
  hue: 0.62,
  once: null,
  pattern: 1,
  plain: { hue: 0.62, pattern: 1 },
  steered: { count: 0, since: 0 },
  swamAt: 0,
  wallet: null,
  who: "from:somewhere",
};

const REEF: Reef = {
  at: 5_000_000,
  fish: 0,
  glass: 3,
  kotako: KOTAKO,
  newId: "new-fish",
  own: 0,
  real: 9_000_000,
};

/** A fish that keeps by Kotako, and has for a long while. */
const BY_KOTAKO: VisitorFish = {
  follows: true,
  from: besideKotako("by", KOTAKO),
  gesture: null,
  holder: null,
  hue: SEAT.hue,
  id: "by",
  pattern: SEAT.pattern,
  rise: { at: 0, from: 0, to: 0 },
  setOff: 0,
  to: KOTAKO,
};

/** A fish that is well off from Kotako. */
/** A point a long way off across the deep of the reef. */
const FAR_OFF = { x: 500, y: 50 };

const OFF: VisitorFish = {
  ...BY_KOTAKO,
  follows: false,
  from: { x: 50, y: 50 },
  id: "off",
  to: { x: 50, y: 50 },
};

/** What a viewer may send: anything at all, as JSON. */
type Sent = Readonly<Record<string, Json>>;

const asked = (fields: Sent): string =>
  JSON.stringify({ type: ASK_MESSAGE, ...fields });

describe("what a viewer asks of its fish", () => {
  it("is read when it is one of the things a fish can do", () => {
    expect(readAsk(asked({ do: "join" }))).toStrictEqual({ do: "join" });
    expect(readAsk(asked({ do: "leave" }))).toStrictEqual({ do: "leave" });
    expect(readAsk(asked({ do: "follow" }))).toStrictEqual({ do: "follow" });
    expect(readAsk(asked({ do: "glass" }))).toStrictEqual({ do: "glass" });
  });

  it("is a swim to a point, kept on the map", () => {
    expect(readAsk(asked({ do: "swim", to: { x: 12, y: 34 } }))).toStrictEqual({
      do: "swim",
      to: { x: 12, y: 34 },
    });
    expect(readAsk(asked({ do: "steer", to: { x: 1, y: 2 } }))).toStrictEqual({
      do: "steer",
      high: null,
      to: { x: 1, y: 2 },
    });
    expect(
      [3, -5, 900, "up"].map((high) =>
        readAsk(asked({ do: "steer", high, to: { x: 1, y: 2 } }))
      )
    ).toMatchObject([
      { high: 3 },
      { high: 0 },
      { high: HIGHEST },
      { high: null },
    ]);
    expect(
      readAsk(asked({ do: "swim", to: { x: -40, y: 99_999 } }))
    ).toStrictEqual({ do: "swim", to: { x: 0, y: 680 } });
  });

  it("is nothing when it is anything else", () => {
    expect(readAsk("not JSON")).toBeNull();
    expect(readAsk(JSON.stringify({ do: "join" }))).toBeNull();
    expect(readAsk(asked({ do: 5 }))).toBeNull();
    expect(readAsk(asked({ do: "say", text: "hello" }))).toBeNull();
    expect(readAsk(asked({ do: "swim" }))).toBeNull();
  });

  it("is nothing when a swim is to somewhere that is no point", () => {
    expect(readAsk(asked({ do: "swim", to: { x: "x", y: 3 } }))).toBeNull();
    expect(readAsk(asked({ do: "follow", to: { x: 1, y: 3 } }))).toStrictEqual({
      do: "follow",
    });
    expect(readAsk(asked({ do: "dance", to: { x: 1, y: 3 } }))).toBeNull();
  });

  it("comes as words, and not as bytes", () => {
    expect(isWords("words")).toBeTruthy();
    expect(isWords(new ArrayBuffer(2))).toBeFalsy();
  });
});

describe("becoming a fish", () => {
  it("brings a new fish in from a little way off, to keep by Kotako", () => {
    const { seat, why } = answerAsk(SEAT, { do: "join" }, REEF);

    expect(why).toBeNull();
    expect(seat.fish).toMatchObject({
      follows: true,
      gesture: null,
      hue: SEAT.hue,
      id: REEF.newId,
      pattern: SEAT.pattern,
      rise: { at: 0, from: 0, to: 0 },
      setOff: REEF.at,
      to: besideKotako(REEF.newId, KOTAKO),
    });
  });

  it("keeps the fish a visitor already is", () => {
    const seat = { ...SEAT, fish: BY_KOTAKO };

    expect(answerAsk(seat, { do: "join" }, REEF).seat.fish).toBe(BY_KOTAKO);
  });

  it("is turned down when the reef is full, or a place has fish enough", () => {
    expect(
      answerAsk(SEAT, { do: "join" }, { ...REEF, fish: FISH_MOST }).why
    ).toBe("The reef is full of fish just now. Try again soon.");
    expect(
      answerAsk(SEAT, { do: "join" }, { ...REEF, own: FISH_EACH }).why
    ).toBe("You are a fish on the reef already.");
  });

  it("is undone by leaving, and leaving with no fish is no matter", () => {
    const seat = { ...SEAT, fish: BY_KOTAKO };

    expect(answerAsk(seat, { do: "leave" }, REEF).seat.fish).toBeNull();
    expect(answerAsk(SEAT, { do: "bubbles" }, REEF)).toStrictEqual({
      done: null,
      seat: SEAT,
      why: null,
    });
  });
});

describe("swimming", () => {
  it("sets off from where the fish is now for where it was asked", () => {
    const seat = { ...SEAT, fish: OFF };
    const to = { x: 90, y: 90 };
    const { seat: after } = answerAsk(seat, { do: "swim", to }, REEF);

    expect(after.fish).toMatchObject({
      follows: false,
      from: OFF.to,
      setOff: REEF.at,
      to,
    });
    expect(after.swamAt).toBe(REEF.real);
  });

  it("follows Kotako when asked to", () => {
    const seat = { ...SEAT, fish: OFF };

    expect(
      answerAsk(seat, { do: "follow" }, REEF).seat.fish?.follows
    ).toBeTruthy();
  });

  it("turns as often as a hand asks, and is let go by without a word past that", () => {
    const to = { x: 60, y: 80 };
    const ask = { do: "steer", high: null, to } as const;
    let seat: Seat = { ...SEAT, fish: OFF, swamAt: REEF.real };

    for (let turn = 0; turn < STEERS_MOST; turn += 1) {
      ({ seat } = answerAsk(seat, ask, REEF));
    }

    const over = answerAsk(
      seat,
      { do: "steer", high: null, to: { x: 1, y: 1 } },
      REEF
    );

    const later = { ...REEF, real: REEF.real + STEERS_WINDOW_MS };

    const after = answerAsk(
      seat,
      { do: "steer", high: null, to: { x: 1, y: 1 } },
      later
    );

    expect(seat.fish).toMatchObject({ follows: false, setOff: REEF.at, to });
    expect(over).toStrictEqual({ done: null, seat, why: null });
    expect(after.seat.fish?.to).toStrictEqual({ x: 1, y: 1 });
    expect(after.seat.steered.count).toBe(1);
  });

  it("rises as high as it is asked to, holds there as it swims on, and sinks to follow", () => {
    const up = { do: "steer", high: HIGHEST, to: FAR_OFF } as const;
    const rising = answerAsk({ ...SEAT, fish: OFF }, up, REEF);
    const later = { ...REEF, at: REEF.at + 2000, real: REEF.real + 60_000 };

    const swum = answerAsk(rising.seat, { do: "swim", to: FAR_OFF }, later);
    const followed = answerAsk(rising.seat, { do: "follow" }, later);
    const risen = 2 * RISE_SPEED;

    expect(rising.seat.fish?.rise).toStrictEqual({
      at: REEF.at,
      from: 0,
      to: HIGHEST,
    });
    expect(swum.seat.fish?.rise).toMatchObject({ from: risen, to: risen });
    expect(followed.seat.fish?.rise).toMatchObject({ from: risen, to: 0 });
  });

  it("waits a moment between one swim and the next", () => {
    const seat = {
      ...SEAT,
      fish: OFF,
      swamAt: REEF.real - SWIM_REST_MS + 1,
    };

    expect(answerAsk(seat, { do: "follow" }, REEF).why).toBe(
      "Your fish needs a moment first."
    );
  });
});

describe("what else a fish does", () => {
  it("is shown, and told to Kotako when the fish is by Kotako", () => {
    const seat = { ...SEAT, fish: BY_KOTAKO };
    const { done, seat: after } = answerAsk(seat, { do: "nudge" }, REEF);

    expect(done).toBe("nudge");
    expect(after.fish?.gesture).toStrictEqual({ at: REEF.at, kind: "nudge" });
    expect(after.gesturedAt).toBe(REEF.real);
  });

  it("is shown but not told when the fish is off by itself", () => {
    const seat = { ...SEAT, fish: OFF };
    const { done, seat: after } = answerAsk(seat, { do: "loop" }, REEF);

    expect(done).toBeNull();
    expect(after.fish?.gesture?.kind).toBe("loop");
  });

  it("waits a few moments between one and the next", () => {
    const seat = {
      ...SEAT,
      fish: BY_KOTAKO,
      gesturedAt: REEF.real - GESTURE_REST_MS + 1,
    };

    expect(answerAsk(seat, { do: "bubbles" }, REEF).why).toBe(
      "Your fish needs a moment first."
    );
  });

  it("is a nudge or sea glass only by Kotako", () => {
    const seat = { ...SEAT, fish: OFF };

    expect(answerAsk(seat, { do: "nudge" }, REEF).why).toBe(
      "Swim up to Kotako first."
    );
    expect(answerAsk(seat, { do: "glass" }, REEF).why).toBe(
      "Swim up to Kotako first."
    );
  });

  it("leaves sea glass only while there is some left for the day", () => {
    const seat = { ...SEAT, fish: BY_KOTAKO };

    expect(answerAsk(seat, { do: "glass" }, REEF).done).toBe("glass");
    expect(answerAsk(seat, { do: "glass" }, { ...REEF, glass: 0 }).why).toBe(
      "You have left all your sea glass for today."
    );
  });
});

describe("a holder's fish", () => {
  it("shows its kind and its age, and nothing of what is held", () => {
    const seat = {
      ...SEAT,
      holder: { age: 1, coins: 1_500_000, days: 12, kind: "manta" as const },
    };

    expect(
      answerAsk(seat, { do: "join" }, REEF).seat.fish?.holder
    ).toStrictEqual({ age: 1, kind: "manta" });
  });
});

describe("what Kotako is told of the fish", () => {
  it("is sea glass as news, by the fish's colour", () => {
    expect(newsOfGlass("blue fish", 77)).toStrictEqual({
      at: 77,
      kind: "fish",
      text: "A little blue fish left Kotako a bit of sea glass.",
    });
  });

  it("is what each fish did, and how often, once", () => {
    expect(
      describeDoings([
        { id: 1, kind: "bubbles", name: "blue fish" },
        { id: 2, kind: "bubbles", name: "blue fish" },
        { id: 3, kind: "nudge", name: "red manta" },
        { id: 4, kind: "loop", name: "pink fish" },
        { id: 5, kind: "loop", name: "pink fish" },
        { id: 6, kind: "loop", name: "pink fish" },
        { id: 7, kind: "a song", name: "pink fish" },
      ])
    ).toStrictEqual([
      "a blue fish blew bubbles at you twice",
      "a red manta nudged you",
      "a pink fish did a loop by you 3 times",
    ]);
  });

  it("is a few things at the most", () => {
    const many = [
      "red",
      "orange",
      "yellow",
      "green",
      "teal",
      "blue",
      "pink",
    ].map((colour, id) => ({ id, kind: "loop", name: `${colour} fish` }));

    expect(describeDoings(many)).toHaveLength(6);
  });
});
