import { describe, expect, it } from "bun:test";

import type { WornHolder } from "../../src/world/holder.ts";
import {
  HEATS,
  PEARL_DAYS,
  PEARL_HOLDS_LEAST,
  PEARL_SEEN,
  STANDINGS,
  goingFrom,
  heatAt,
  isHeat,
  isStanding,
  mayHunt,
  nearestOn,
} from "../../src/world/pearl.ts";

const HOLDER: WornHolder = {
  age: 1,
  coins: PEARL_HOLDS_LEAST,
  days: PEARL_DAYS,
  kind: "reef_fish",
};

describe("how near a pearl is", () => {
  it("is warmer the nearer a fish gets, and seen once it is close by", () => {
    expect([900, 300, 150, 90, PEARL_SEEN, 0].map(heatAt)).toStrictEqual([
      "cold",
      "cool",
      "warm",
      "hot",
      "seen",
      "seen",
    ]);
  });

  it("is getting warmer or colder only where a fish is really getting on", () => {
    expect(goingFrom(100, 80, 2)).toBe("warmer");
    expect(goingFrom(80, 100, 2)).toBe("colder");
    expect(goingFrom(100, 99, 2)).toBeNull();
    // Just turned, it has not gone any way yet.
    expect(goingFrom(100, 100, 0)).toBeNull();
  });

  it("goes by the whole of the way a fish came, and not only its ends", () => {
    const west = { x: 0, y: 0 };
    const east = { x: 100, y: 0 };

    expect(nearestOn(west, east, { x: 50, y: 3 })).toBeCloseTo(3);
    expect(nearestOn(west, east, { x: 130, y: 40 })).toBeCloseTo(50);
    expect(nearestOn(west, east, { x: -3, y: 4 })).toBeCloseTo(5);
    expect(nearestOn(west, west, { x: 3, y: 4 })).toBeCloseTo(5);
  });
});

describe("who may look for a pearl", () => {
  it("is anyone who holds a thousand, and has held the coin for a week", () => {
    expect(PEARL_HOLDS_LEAST).toBe(1000);
    expect(mayHunt(HOLDER)).toBeNull();
    expect(mayHunt({ ...HOLDER, coins: 999 })).toBe("few");
    expect(mayHunt({ ...HOLDER, days: 6 })).toBe("young");
  });

  it("is said in words that are known from any others", () => {
    expect(HEATS.every(isHeat)).toBeTruthy();
    expect(STANDINGS.every(isStanding)).toBeTruthy();
    expect([isHeat("boiling"), isStanding("asleep")]).toStrictEqual([
      false,
      false,
    ]);
  });
});
