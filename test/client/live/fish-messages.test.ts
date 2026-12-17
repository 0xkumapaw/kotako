import { describe, expect, it } from "bun:test";

import { readHeard } from "../../../src/client/live/fish-messages.ts";
import type { PlantWord } from "../../../src/client/live/fish-messages.ts";
import type { Json } from "../../../src/server/json.ts";
import { FISH_MESSAGE, LOW, YOU_MESSAGE } from "../../../src/world/fish.ts";
import type { VisitorFish } from "../../../src/world/fish.ts";
import { WALLET_MESSAGE } from "../../../src/world/holder.ts";
import { PEARL_MESSAGE } from "../../../src/world/pearl.ts";
import { PLANT_MESSAGE } from "../../../src/world/plants.ts";

/** What is made of word of a planting, with these things in it. */
const heardOfPlant = (fields: Record<string, Json>) =>
  readHeard(JSON.stringify({ ...fields, type: PLANT_MESSAGE }));

const FISH: VisitorFish = {
  follows: true,
  from: { x: 1, y: 2 },
  gesture: { at: 40, kind: "loop" },
  holder: { age: 2, kind: "manta" },
  hue: 0.3,
  id: "fish-one",
  pattern: 2,
  rise: { at: 0, from: 0, to: 0 },
  setOff: 30,
  to: { x: 3, y: 4 },
};

const fishSaying = (fish: readonly unknown[]): string =>
  JSON.stringify({ fish, type: FISH_MESSAGE });

/** How a fish is read to be rising, from what was said of it. */
const riseOf = (said: Json) => {
  const heard = readHeard(
    JSON.stringify({ fish: [{ ...FISH, rise: said }], type: FISH_MESSAGE })
  );

  return heard?.type === "fish" ? heard.fish[0]?.rise : null;
};

describe("what the server says of the fish", () => {
  it("is every fish, as it was sent", () => {
    expect(readHeard(fishSaying([FISH]))).toStrictEqual({
      fish: [FISH],
      type: "fish",
    });
  });

  it("passes over a fish that is not one, and takes a gesture that is not one as none", () => {
    const odd = [
      { ...FISH, hue: "blue" },
      { ...FISH, to: { x: 1 } },
      { ...FISH, from: null },
      "a fish",
      {
        ...FISH,
        follows: "yes",
        gesture: { at: 3, kind: "a dance" },
        holder: { age: 2, kind: "kraken" },
        id: "b",
      },
    ];

    expect(readHeard(fishSaying(odd))).toStrictEqual({
      fish: [{ ...FISH, follows: false, gesture: null, holder: null, id: "b" }],
      type: "fish",
    });
  });

  it("is which fish is this viewer's, and why something could not be done", () => {
    const you = { glass: 2, id: "fish-one", why: null };
    const none = { glass: null, id: null, why: "The reef is full." };

    expect(
      readHeard(JSON.stringify({ ...you, type: YOU_MESSAGE }))
    ).toStrictEqual({ type: "you", you });
    expect(
      readHeard(JSON.stringify({ ...none, type: YOU_MESSAGE }))
    ).toStrictEqual({ type: "you", you: none });
  });

  it("is how asking about a wallet stands, with nothing taken that is amiss", () => {
    const holder = { age: 1, coins: 2_000_000, days: 9, kind: "manta" };
    const word = { holder, once: null, pass: "a-pass", why: null };

    expect(
      readHeard(JSON.stringify({ ...word, type: WALLET_MESSAGE }))
    ).toStrictEqual({
      type: "wallet",
      word: {
        holder: { ...holder, kind: "manta" },
        once: null,
        pass: "a-pass",
        why: null,
      },
    });
    expect(
      readHeard(
        JSON.stringify({
          holder: { ...holder, days: "many" },
          once: 5,
          type: WALLET_MESSAGE,
        })
      )
    ).toStrictEqual({
      type: "wallet",
      word: { holder: null, once: null, pass: null, why: null },
    });
  });

  it("is how a fish is rising, and down by the sand where nothing fit is said", () => {
    const rise = { at: 9, from: 1, to: 4 };

    expect(riseOf(rise)).toStrictEqual(rise);
    expect(riseOf({ ...rise, to: "up" })).toStrictEqual(LOW);
    expect(riseOf(null)).toStrictEqual(LOW);
  });

  it("is how a hunt for a pearl is going, with anything amiss left out", () => {
    const word = {
      at: { x: 4, y: 5 },
      found: null,
      going: "warmer",
      heat: "seen",
      standing: "hunting",
    };

    const heard = (fields: Record<string, Json>) =>
      readHeard(JSON.stringify({ ...word, ...fields, type: PEARL_MESSAGE }));

    expect(heard({})).toMatchObject({ type: "pearl", word });
    expect(
      heard({ at: { x: "here" }, found: 0.02, going: "up", heat: "boiling" })
    ).toMatchObject({
      word: { at: null, found: 0.02, going: null, heat: null },
    });
    expect(heard({ standing: "asleep" })).toBeNull();
  });

  it("is how a planting stands, with anything amiss left out", () => {
    const sign = { wallet: "a-wallet", wire: "a-burn" };
    const planted = { kind: "arch", place: "wreck" };

    expect(heardOfPlant({ planted, sign, why: "Full." })).toStrictEqual({
      type: "plant",
      // SAFETY: these are a kind and a place, as they are written above.
      word: { planted, sign, why: "Full." } as PlantWord,
    });

    const amiss: Record<string, Json>[] = [
      { planted: { ...planted, kind: "palm" }, sign: { wire: "a-burn" } },
      { planted: { ...planted, place: "moon" }, sign: "a-burn" },
      {},
    ];

    for (const each of amiss) {
      expect(heardOfPlant(each)).toStrictEqual({
        type: "plant",
        word: { planted: null, sign: null, why: null },
      });
    }
  });

  it("is nothing when it is not what it should be", () => {
    expect(readHeard("not JSON")).toBeNull();
    expect(
      readHeard(JSON.stringify({ fish: "many", type: FISH_MESSAGE }))
    ).toBeNull();
    expect(
      readHeard(
        JSON.stringify({ glass: "two", id: null, type: YOU_MESSAGE, why: null })
      )
    ).toBeNull();
    expect(readHeard(JSON.stringify({ type: "something:else" }))).toBeNull();
  });
});
