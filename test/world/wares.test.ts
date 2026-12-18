import { describe, expect, it } from "bun:test";

import {
  BUY_SIZES,
  FLOOR_LEAST,
  FLOOR_MOST,
  SHELL_NAMES,
  SIZE_SHARES,
  TARGET_LEAST,
  TARGET_MOST,
  isBuySize,
  isFloor,
  isTarget,
  shellNameOf,
  tidyShellName,
} from "../../src/world/wares.ts";

/**
 * What the turtle's shells are called, and what a swap may ask for. A name
 * is worked out from an address and from nothing else, so the same thing is
 * the same shell on every visit and to every viewer.
 */

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const OTHER = "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump";

describe("the name of a shell", () => {
  it("is the same every time for the same address", () => {
    expect(shellNameOf(BONK)).toBe(shellNameOf(BONK));
    expect(shellNameOf(BONK)).toMatch(/^[a-z]+ [a-z]+$/u);
    expect(shellNameOf(BONK)).not.toBe(shellNameOf(OTHER));
  });

  it("moves along a name at a time when the first is taken", () => {
    const names = new Set(
      Array.from({ length: SHELL_NAMES }, (_, turn) => shellNameOf(BONK, turn))
    );

    expect(names.size).toBe(SHELL_NAMES);
    expect(shellNameOf(BONK, SHELL_NAMES)).toBe(shellNameOf(BONK));
    expect(shellNameOf("")).toMatch(/^[a-z]+ [a-z]+$/u);
  });

  it("is looked up however it was written", () => {
    expect(tidyShellName("  Spotted   COWRIE ")).toBe("spotted cowrie");
  });
});

describe("what a swap may ask for", () => {
  it("is one of three sizes, the largest a tenth of the pocket", () => {
    expect(BUY_SIZES.map((size) => SIZE_SHARES[size])).toEqual([
      0.025, 0.05, 0.1,
    ]);
    expect(isBuySize("full")).toBeTruthy();
    expect(isBuySize("all of it")).toBeFalsy();
  });

  it("has a floor and a target in whole percent, within bounds", () => {
    expect(isFloor(FLOOR_LEAST)).toBeTruthy();
    expect(isFloor(FLOOR_MOST)).toBeTruthy();
    expect(isFloor(FLOOR_LEAST - 1)).toBeFalsy();
    expect(isFloor(FLOOR_MOST + 1)).toBeFalsy();
    expect(isFloor(12.5)).toBeFalsy();
    expect(isTarget(TARGET_LEAST)).toBeTruthy();
    expect(isTarget(TARGET_MOST)).toBeTruthy();
    expect(isTarget(TARGET_LEAST - 1)).toBeFalsy();
    expect(isTarget(TARGET_MOST + 1)).toBeFalsy();
    expect(isTarget(20.5)).toBeFalsy();
  });
});
