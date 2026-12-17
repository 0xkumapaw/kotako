import { describe, expect, it } from "bun:test";

import {
  FISH_SPEED,
  GESTURES,
  HIGHEST,
  RISE_SPEED,
  NEAR_KOTAKO,
  PATTERNS,
  besideKotako,
  colourOf,
  fishAt,
  highAt,
  isGesture,
  isNearKotako,
  lookOf,
  nameOfFish,
  onMap,
  risingTo,
  roofAt,
} from "../../src/world/fish.ts";
import type { VisitorFish } from "../../src/world/fish.ts";
import { MAP_HEIGHT, MAP_WIDTH, PLACES } from "../../src/world/map.ts";

const KOTAKO = { x: 400, y: 300 };

/** A fish that set off from one point for another at a moment. */
const swimming = (fish: Partial<VisitorFish> = {}): VisitorFish => ({
  follows: false,
  from: { x: 100, y: 100 },
  gesture: null,
  holder: null,
  hue: 0.5,
  id: "fish-one",
  pattern: 0,
  rise: { at: 0, from: 0, to: 0 },
  setOff: 1_000_000,
  to: { x: 200, y: 100 },
  ...fish,
});

describe("what a fish can do", () => {
  it("is one of four things, and nothing else", () => {
    expect(GESTURES.every(isGesture)).toBeTruthy();
    expect(isGesture("say")).toBeFalsy();
  });
});

const rise = { at: 2_000_000, from: 1, to: 6 };

/** How high a fish is so many seconds after it began to rise. */
const at = (fish: VisitorFish, seconds: number): number =>
  highAt(fish, rise.at + seconds * 1000, KOTAKO);

describe("how high a fish is", () => {
  it("goes from one height to another at its own speed, and stays there", () => {
    const up = swimming({ rise });
    const down = swimming({ rise: { ...rise, from: 6, to: 1 } });

    expect([-5, 0, 1, 60].map((seconds) => at(up, seconds))).toStrictEqual([
      1,
      1,
      1 + RISE_SPEED,
      6,
    ]);
    expect([0, 1, 60].map((seconds) => at(down, seconds))).toStrictEqual([
      6,
      6 - RISE_SPEED,
      1,
    ]);
  });

  it("is nothing over the Shallows, whatever height it swam in at", () => {
    const { shallows } = PLACES;
    const high = { at: 0, from: HIGHEST, to: HIGHEST };
    const over = swimming({ from: shallows, rise: high, to: shallows });

    expect(roofAt(KOTAKO)).toBe(HIGHEST);
    expect(roofAt(shallows)).toBe(0);
    expect(at(over, 0)).toBe(0);
  });

  it("changes from where it is, to a height named or to none other", () => {
    const up = swimming({ rise });
    const now = 2_001_000;

    expect(risingTo(up, now, KOTAKO, 0)).toStrictEqual({
      at: now,
      from: 1 + RISE_SPEED,
      to: 0,
    });
    expect(risingTo(up, now, KOTAKO, null).to).toBe(1 + RISE_SPEED);
  });

  it("is too high to be with Kotako from well over its head", () => {
    const over = { from: KOTAKO, to: KOTAKO };
    const high = { at: 0, from: 7, to: 7 };

    expect(isNearKotako(swimming(over), 0, KOTAKO)).toBeTruthy();
    expect(
      isNearKotako(swimming({ ...over, rise: high }), 0, KOTAKO)
    ).toBeFalsy();
  });
});

describe("what a fish is called", () => {
  it("is by its colour, and by its kind where that can be seen", () => {
    expect([
      nameOfFish(0.62, null),
      nameOfFish(0.62, { age: 1, kind: "reef_fish" }),
      nameOfFish(0.62, { age: 1, kind: "whale_shark" }),
    ]).toStrictEqual(["blue fish", "blue fish", "blue whale shark"]);
  });
});

describe("how a visitor's fish looks", () => {
  it("is the same for the same visitor, and another for another", () => {
    expect(lookOf("visitor-a")).toStrictEqual(lookOf("visitor-a"));
    expect(lookOf("visitor-a")).not.toStrictEqual(lookOf("visitor-b"));
  });

  it("is a colour round the wheel and one of the patterns", () => {
    const { hue, pattern } = lookOf("visitor-a");

    expect(hue).toBeGreaterThanOrEqual(0);
    expect(hue).toBeLessThan(1);
    expect(pattern).toBeGreaterThanOrEqual(0);
    expect(pattern).toBeLessThan(PATTERNS);
  });

  it("has a colour with a name, wherever round the wheel it is", () => {
    expect(colourOf(0)).toBe("red");
    expect(colourOf(0.62)).toBe("blue");
    expect(colourOf(0.95)).toBe("pink");
    expect(colourOf(1.25)).toBe(colourOf(0.25));
    expect(colourOf(-0.75)).toBe(colourOf(0.25));
  });
});

describe("where a fish is", () => {
  it("is kept on the map", () => {
    expect(onMap({ x: -5, y: MAP_HEIGHT + 5 })).toStrictEqual({
      x: 0,
      y: MAP_HEIGHT,
    });
    expect(onMap({ x: MAP_WIDTH + 1, y: 3 })).toStrictEqual({
      x: MAP_WIDTH,
      y: 3,
    });
  });

  it("is where it set off from, until it sets off", () => {
    const fish = swimming();

    expect(fishAt(fish, fish.setOff - 500, KOTAKO)).toStrictEqual(fish.from);
    expect(fishAt(fish, fish.setOff, KOTAKO)).toStrictEqual(fish.from);
  });

  it("goes straight to where it is going, at its own speed, and stays there", () => {
    const fish = swimming();
    const second = fish.setOff + 1000;

    expect(fishAt(fish, second, KOTAKO)).toStrictEqual({
      x: 100 + FISH_SPEED,
      y: 100,
    });
    expect(fishAt(fish, fish.setOff + 60_000, KOTAKO)).toStrictEqual(fish.to);
  });

  it("is there at once when it is going nowhere", () => {
    const fish = swimming({ to: { x: 100, y: 100 } });

    expect(fishAt(fish, fish.setOff, KOTAKO)).toStrictEqual(fish.from);
  });

  it("keeps a spot of its own beside Kotako, when it follows Kotako", () => {
    const fish = swimming({ follows: true });
    const spot = besideKotako(fish.id, KOTAKO);
    const there = fishAt(fish, fish.setOff + 600_000, KOTAKO);

    expect(there.x).toBeCloseTo(spot.x);
    expect(there.y).toBeCloseTo(spot.y);
    expect(besideKotako("fish-two", KOTAKO)).not.toStrictEqual(spot);
  });

  it("is near Kotako when it is close by, and not when it is off", () => {
    const by = swimming({ follows: true });

    const off = swimming({
      to: { x: KOTAKO.x + NEAR_KOTAKO * 2, y: KOTAKO.y },
    });

    const later = by.setOff + 600_000;

    expect(isNearKotako(by, later, KOTAKO)).toBeTruthy();
    expect(isNearKotako(off, later, KOTAKO)).toBeFalsy();
  });
});
