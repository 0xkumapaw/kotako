import { describe, expect, it } from "bun:test";

import {
  Pocket,
  changeOf,
  describeSwap,
  lineOf,
  overOf,
  whenOf,
} from "../../../src/client/panels/pocket.tsx";
import type { PocketPage, PocketTrade } from "../../../src/world/pages.ts";
import { named, wordsOf } from "../hud/on-the-page.ts";
import { asked, draw, settle, withPage } from "../page.ts";
import { keep, keepFailing, keepWaiting, part } from "./almanac.ts";

withPage();

/** Noon on the ninth of December 2026, in UTC. */
const NOON = Date.UTC(2026, 11, 9, 12);
const HOUR = 60 * 60 * 1000;

const COW = "CowCowCowCowCowCowCowCowCowCowCowCowCowCow11";

/** A buy Kotako asked for, with some things changed. */
const trade = (change: Partial<PocketTrade> = {}): PocketTrade => ({
  at: NOON,
  cause: "asked",
  coins: 2500,
  cost: null,
  floor: 20,
  id: 1,
  made: true,
  mint: COW,
  practice: true,
  shell: "spotted cowrie",
  side: "buy",
  signature: null,
  sol: 0.25,
  symbol: "COW",
  target: 60,
  why: "more are taking it up",
  ...change,
});

/** A pocket with nothing done with it yet. */
const EMPTY: PocketPage = {
  carried: [],
  held: [],
  line: [],
  losses: 0,
  made: 0,
  open: 0,
  practice: false,
  realised: 0,
  seed: 5,
  sol: 5,
  trades: [],
  wins: 0,
  worth: 5,
};

/** One that has been swapping a while. */
const BUSY: PocketPage = {
  carried: [
    { mint: COW, shell: "spotted cowrie", symbol: "COW" },
    { mint: "OddOddOddOdd1111", shell: "pale cone", symbol: null },
  ],
  held: [
    {
      boughtAt: NOON,
      cost: 0.25,
      floor: 20,
      mint: COW,
      shell: "spotted cowrie",
      symbol: "COW",
      target: 60,
      worth: 0.3,
    },
  ],
  line: [
    { at: NOON - 2 * HOUR, worth: 5 },
    { at: NOON - HOUR, worth: 4.9 },
    { at: NOON, worth: 5.15 },
  ],
  losses: 1,
  made: 3,
  open: 0.05,
  practice: true,
  realised: -0.1,
  seed: 5,
  sol: 4.85,
  trades: [
    trade({ id: 3 }),
    trade({
      cause: "floor",
      cost: 0.5,
      floor: null,
      id: 2,
      mint: "OddOddOddOdd1111",
      shell: "pale cone",
      side: "sell",
      signature: "5hQ1ZzY8mN3kLp2WvXc7RtB6dFgJ4sA9",
      sol: 0.4,
      symbol: null,
      target: null,
      why: null,
    }),
  ],
  wins: 0,
  worth: 5.15,
};

const open = async (page: PocketPage): Promise<HTMLElement> => {
  keep(new Map([["/api/pocket", page]]));
  const within = await draw(<Pocket />);
  await settle();

  return within;
};

describe("the page on Kotako's pocket", () => {
  it("says it is looking until the reef answers, and asks only for the pocket", async () => {
    keepWaiting();
    const within = await draw(<Pocket />);

    expect(wordsOf(within, "output")).toStrictEqual([
      "Looking in Kotako’s pocket…",
    ]);
    expect(asked.map((request) => new URL(request.url).pathname)).toStrictEqual(
      ["/api/pocket"]
    );
  });

  it("says so on a reef where Kotako has none, and when the reef cannot be asked", async () => {
    keep(new Map());
    const none = await draw(<Pocket />);
    await settle();
    const missing = wordsOf(none, "output");
    keepFailing();
    const failed = await draw(<Pocket />);
    await settle();

    expect(missing).toStrictEqual(["Kotako has no pocket on this reef."]);
    expect(wordsOf(failed, "output")).toStrictEqual([
      "The reef could not be asked about the pocket. Try again in a moment.",
    ]);
  });

  it("has nothing to list in a pocket nothing has been done with", async () => {
    const within = await open(EMPTY);

    expect(wordsOf(part(within, "Shells Kotako holds"), "p")).toStrictEqual([
      "None just now.",
    ]);
    expect(wordsOf(part(within, "Every swap"), "p")).toStrictEqual([
      "Kotako has not asked the turtle for anything yet.",
    ]);
    expect(wordsOf(part(within, "What the turtle carries"), "p")).toStrictEqual(
      ["Nothing just now: nothing on the market passed the reef’s checks."]
    );
    expect(within.querySelector("svg")).toBeNull();
    expect(within.textContent).not.toContain("This is practice.");
  });

  it("says what the pocket comes to beside what it began with", async () => {
    const within = await open(BUSY);
    const figures = part(within, "What it comes to");

    expect(wordsOf(figures, "dd")).toStrictEqual([
      "5.15 SOL",
      "5 SOL",
      "4.85 SOL",
      "−0.1 SOL",
      "+0.05 SOL",
      "3",
      "0, 1",
    ]);
    expect(figures.textContent).toContain("+3.0%");
    expect(within.textContent).toContain("This is practice.");
    expect(figures.querySelector("svg")?.getAttribute("aria-label")).toBe(
      "What the pocket has come to since 9 Dec, 10:00 UTC: 5.15 SOL now, from 5 SOL."
    );
  });

  it("shows each shell held as the coin it is, with the way to look it up", async () => {
    const within = await open(BUSY);
    const held = part(within, "Shells Kotako holds");

    const link = named(
      held,
      "COW, the coin the spotted cowrie is, on Solscan, in a new tab"
    );

    expect(link.getAttribute("href")).toBe(`https://solscan.io/token/${COW}`);
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(wordsOf(held, "li p")).toStrictEqual([
      "Cost 0.25 SOL, worth 0.3 SOL now. The turtle takes it back 20% under or 60% over.",
    ]);
    expect(held.textContent).toContain("+20.0%");
  });

  it("lists every swap with what changed hands and Kotako's reason", async () => {
    const within = await open(BUSY);
    const swaps = part(within, "Every swap");

    expect(wordsOf(swaps, "li p")).toStrictEqual([
      "Bought for 0.25 SOL (2,500 of the coin), to let go 20% under or 60% over.",
      "Kotako’s reason: “more are taking it up”",
      "Sold for 0.4 SOL (2,500 of the coin): −0.1 SOL on what it cost.",
      "It fell to the floor Kotako set, and the turtle took it back.",
    ]);
    expect(wordsOf(swaps, "time")).toStrictEqual([
      "9 Dec, 12:00 UTC",
      "9 Dec, 12:00 UTC",
    ]);
    expect(
      named(swaps, "This swap on Solscan, in a new tab").getAttribute("href")
    ).toBe("https://solscan.io/tx/5hQ1ZzY8mN3kLp2WvXc7RtB6dFgJ4sA9");
  });

  it("shows a coin with no plain ticker by the start of its address", async () => {
    const within = await open(BUSY);
    const carried = part(within, "What the turtle carries");

    expect(wordsOf(carried, "li")).toStrictEqual([
      "spotted cowrie COW",
      "pale cone OddO…",
    ]);
  });
});

describe("a swap, in a line", () => {
  it("says what was asked for when nothing changed hands", () => {
    expect(describeSwap(trade({ made: false, sol: null }))).toBe(
      "Kotako asked to buy it, and nothing changed hands."
    );
    expect(describeSwap(trade({ made: false, side: "sell", sol: null }))).toBe(
      "Kotako asked to sell it, and nothing changed hands."
    );
  });

  it("leaves out what is not known of it", () => {
    expect(
      describeSwap(trade({ coins: null, floor: null, target: null }))
    ).toBe("Bought for 0.25 SOL, to let go 0% under or 0% over.");
    expect(describeSwap(trade({ cost: null, side: "sell" }))).toBe(
      "Sold for 0.25 SOL (2,500 of the coin)."
    );
    expect(describeSwap(trade({ cost: 0.2, side: "sell" }))).toBe(
      "Sold for 0.25 SOL (2,500 of the coin): +0.05 SOL on what it cost."
    );
  });
});

describe("the figures of the pocket", () => {
  it("are written with their sign", () => {
    expect(overOf(0)).toBe("+0 SOL");
    expect(overOf(-1.5)).toBe("−1.5 SOL");
    expect(changeOf(4, 5)).toBe("−20.0%");
    expect(changeOf(5, 0)).toBe("+0.0%");
    expect(whenOf(NOON)).toBe("9 Dec, 12:00 UTC");
  });

  it("are drawn as a line that always has what the pocket began with in it", () => {
    expect(lineOf(BUSY.line, 5)).toStrictEqual({
      path: "0.0,37.6 160.0,60.0 320.0,4.0",
      seedAt: 37.6,
    });
    // A line that never moved, at one moment, is still somewhere.
    expect(lineOf([{ at: NOON, worth: 5 }], 5)).toStrictEqual({
      path: "0.0,60.0",
      seedAt: 60,
    });
    expect(lineOf([], 5)).toStrictEqual({ path: "", seedAt: 60 });
  });
});
