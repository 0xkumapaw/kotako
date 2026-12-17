import { describe, expect, it } from "bun:test";

import {
  HOLDER_KINDS,
  ageFor,
  isHolderKind,
  kindFor,
  seenOf,
  wordsToSign,
} from "../../src/world/holder.ts";

describe("what a holder swims as", () => {
  it("goes by how much is held, and is nothing for nothing", () => {
    expect(
      [0, 1, 99_999, 100_000, 1_000_000, 4_999_999, 5_000_000].map(kindFor)
    ).toStrictEqual([
      null,
      "reef_fish",
      "reef_fish",
      "parrotfish",
      "manta",
      "manta",
      "whale_shark",
    ]);
  });

  it("is one of four kinds, and no other", () => {
    expect(HOLDER_KINDS.every(isHolderKind)).toBeTruthy();
    expect(isHolderKind("kraken")).toBeFalsy();
  });

  it("gets older at seven days, thirty and ninety", () => {
    expect([0, 6, 7, 29, 30, 89, 90, 900].map(ageFor)).toStrictEqual([
      0, 0, 1, 1, 2, 2, 3, 3,
    ]);
  });

  it("shows everyone else nothing of the coins or the days", () => {
    expect(
      seenOf({ age: 1, coins: 2_000_000, days: 8, kind: "manta" })
    ).toStrictEqual({ age: 1, kind: "manta" });
    expect(seenOf(null)).toBeNull();
  });
});

describe("what a wallet is asked to sign", () => {
  it("names the wallet and the one asking, and says it moves nothing", () => {
    const words = wordsToSign("a-wallet", "one-asking");

    expect(words).toContain("Wallet: a-wallet");
    expect(words).toContain("Once: one-asking");
    expect(words).toContain("cannot move anything");
  });
});
