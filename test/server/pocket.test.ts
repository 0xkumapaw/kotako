import { describe, expect, it } from "bun:test";

import type { Ware } from "../../src/server/jobs/scan.ts";
import {
  ARMS,
  STOP_SHARE,
  TRADES_A_DAY,
  afterBuy,
  afterSale,
  buyLamports,
  carriedAs,
  exitsDue,
  gainOf,
  heldAs,
  inSandDollars,
  nameWares,
  newPocket,
  newsOfTrade,
  pageOf,
  pocketSeen,
  priced,
  readPocketSettings,
  sandDollars,
  tradeToldOf,
  whyNotBuy,
  whyNotSell,
  worthOf,
} from "../../src/server/pocket.ts";
import type {
  Holding,
  PocketSettings,
  PocketState,
  TradeRow,
  TradeTold,
} from "../../src/server/pocket.ts";
import { shellNameOf } from "../../src/world/wares.ts";

/**
 * The pocket's own rules: how much a swap may come to, when the turtle
 * takes a shell back unasked, and what Kotako is told of each. None of it
 * asks anything of anyone.
 */

const SOL = 1_000_000_000;
const SEED = 5 * SOL;

const SETTINGS: PocketSettings = { key: null, mode: "practice", seed: SEED };

const ware = (mint: string, change: Partial<Ware> = {}): Ware => ({
  change: { h1: 1, h24: 10, h6: -2 },
  decimals: 6,
  holderChange: 0.5,
  holders: 30_000,
  liquidityUsd: 1_000_000,
  marketCapUsd: 5_000_000,
  mint,
  netBuyers: 40,
  organic: 90,
  symbol: mint.slice(0, 3).toUpperCase(),
  topHolders: 20,
  usd: 0.01,
  volumeUsd: 500_000,
  ...change,
});

/** A pocket whose turtle carries a few shells. */
const pocketWith = (mints: string[], state = newPocket(SEED)): PocketState => ({
  ...state,
  wares: nameWares(
    state,
    mints.map((mint) => ware(mint))
  ),
});

const holding = (change: Partial<Holding> = {}): Holding => ({
  boughtAt: 1000,
  cost: SOL / 4,
  decimals: 6,
  floor: 20,
  mint: "cowmint",
  raw: "2500000000",
  shell: "pink whelk",
  symbol: "COW",
  target: 60,
  worth: SOL / 4,
  ...change,
});

describe("the settings for a pocket", () => {
  it("are there only for a pocket that is turned on and begun with something", () => {
    expect(readPocketSettings("practice", "5", " a-key ")).toEqual({
      key: "a-key",
      mode: "practice",
      seed: SEED,
    });
    expect(readPocketSettings("practice", "0.5", "")).toEqual({
      key: null,
      mode: "practice",
      seed: SOL / 2,
    });
    expect(readPocketSettings("practice", "5", undefined)?.key).toBeNull();
  });

  it("are none for anything else", () => {
    expect(readPocketSettings("", "5", undefined)).toBeNull();
    expect(readPocketSettings(undefined, "5", undefined)).toBeNull();
    expect(readPocketSettings("live", "5", undefined)).toBeNull();
    expect(readPocketSettings("practice", undefined, undefined)).toBeNull();
    expect(readPocketSettings("practice", " ", undefined)).toBeNull();
    expect(readPocketSettings("practice", "lots", undefined)).toBeNull();
    expect(readPocketSettings("practice", "0", undefined)).toBeNull();
    expect(readPocketSettings("practice", "-1", undefined)).toBeNull();
    expect(readPocketSettings("practice", "101", undefined)).toBeNull();
  });
});

describe("what the turtle's shells are called", () => {
  it("is worked out from each one's address", () => {
    const state = pocketWith(["one", "two"]);

    expect(state.wares.map(({ shell }) => shell)).toEqual([
      shellNameOf("one"),
      shellNameOf("two"),
    ]);
    expect(
      carriedAs(state, ` ${shellNameOf("two").toUpperCase()} `)?.mint
    ).toBe("two");
    expect(carriedAs(state, "no such shell")).toBeNull();
  });

  it("stays what it was, for a shell carried before or held", () => {
    const before = pocketWith(["one"]);

    const held: PocketState = {
      ...before,
      holdings: [holding({ mint: "kept", shell: "an old name" })],
      wares: [{ ...ware("one"), shell: "its first name" }],
    };

    expect(
      nameWares(held, [ware("kept"), ware("one"), ware("new")]).map(
        ({ shell }) => shell
      )
    ).toEqual(["an old name", "its first name", shellNameOf("new")]);
  });

  it("moves a new one along when its name is taken", () => {
    const taken: PocketState = {
      ...newPocket(SEED),
      holdings: [holding({ mint: "other", shell: shellNameOf("new") })],
      wares: [{ ...ware("carried"), shell: shellNameOf("new", 1) }],
    };

    const named = nameWares(taken, [ware("new"), ware("carried")]);

    expect(named.map(({ shell }) => shell)).toEqual([
      shellNameOf("new", 2),
      shellNameOf("new", 1),
    ]);
  });
});

describe("what a buy may come to", () => {
  it("is a share of everything the pocket is worth", () => {
    const state: PocketState = {
      ...newPocket(4 * SOL),
      holdings: [holding({ worth: SOL })],
    };

    expect(worthOf(state)).toBe(SEED);
    expect(buyLamports(state, "small")).toBe(SOL / 8);
    expect(buyLamports(state, "middle")).toBe(SOL / 4);
    expect(buyLamports(state, "full")).toBe(SOL / 2);
  });

  it("is let through for a shell the turtle carries", () => {
    const state = pocketWith(["one"]);
    const shell = shellNameOf("one");

    expect(whyNotBuy(state, SETTINGS, { shell, size: "full" }, 0)).toBeNull();
  });

  it("is turned down for a shell the turtle has not got", () => {
    expect(
      whyNotBuy(
        pocketWith(["one"]),
        SETTINGS,
        { shell: " Golden  Conch", size: "small" },
        0
      )
    ).toBe('The turtle has no shell called "golden conch" just now.');
  });

  it("is turned down once the day's swaps are used up", () => {
    const state = pocketWith(["one"]);
    const ask = { shell: shellNameOf("one"), size: "small" } as const;

    expect(whyNotBuy(state, SETTINGS, ask, TRADES_A_DAY)).toBe(
      "The turtle has done all its swapping with you for today."
    );
  });

  it("is turned down for a pocket that has come to too little", () => {
    const light = pocketWith(["one"], newPocket(SEED * STOP_SHARE - 1));
    const ask = { shell: shellNameOf("one"), size: "small" } as const;

    expect(whyNotBuy(light, SETTINGS, ask, 0)).toBe(
      "Your pocket is too light to buy with any more. You can still sell what you hold."
    );
  });

  it("is turned down with a shell in every arm, unless it is more of one held", () => {
    const base = pocketWith(["one", "arm0"]);

    const full: PocketState = {
      ...base,
      holdings: Array.from({ length: ARMS }, (_, index) =>
        holding({ mint: `arm${index}`, shell: `shell ${index}`, worth: 1 })
      ),
    };

    expect(
      whyNotBuy(full, SETTINGS, { shell: shellNameOf("one"), size: "small" }, 0)
    ).toBe(
      "You have a shell in every arm. Let one go before you take another."
    );
    expect(
      whyNotBuy(
        full,
        SETTINGS,
        { shell: shellNameOf("arm0"), size: "small" },
        0
      )
    ).toBeNull();
  });

  it("is turned down when one shell would be too much of the pocket", () => {
    const base = pocketWith(["one"], newPocket(SEED - SOL / 4));
    const shell = shellNameOf("one");

    const holds: PocketState = {
      ...base,
      holdings: [holding({ mint: "one", shell, worth: SOL / 4 })],
    };

    expect(whyNotBuy(holds, SETTINGS, { shell, size: "middle" }, 0)).toBeNull();
    expect(whyNotBuy(holds, SETTINGS, { shell, size: "full" }, 0)).toBe(
      `You hold about as much ${shell} as one shell should take of your pocket. Buy smaller, or leave it.`
    );
  });

  it("is turned down when there are not the sand dollars loose for it", () => {
    const base = pocketWith(["one"], newPocket(SOL / 10));

    const tiedUp: PocketState = {
      ...base,
      holdings: [holding({ worth: SEED })],
    };

    expect(
      whyNotBuy(
        tiedUp,
        SETTINGS,
        { shell: shellNameOf("one"), size: "full" },
        0
      )
    ).toBe(
      "You have not that many sand dollars loose. Sell something first, or buy smaller."
    );
  });
});

describe("what a sale needs", () => {
  it("is a shell Kotako holds, and a swap left in the day", () => {
    const state: PocketState = { ...newPocket(SEED), holdings: [holding()] };

    expect(whyNotSell(state, "Pink Whelk", 0)).toBeNull();
    expect(heldAs(state, "pink  whelk")?.mint).toBe("cowmint");
    expect(whyNotSell(state, "golden conch", 0)).toBe(
      'You hold no shell called "golden conch".'
    );
    expect(whyNotSell(state, "pink whelk", TRADES_A_DAY)).toBe(
      "The turtle has done all its swapping with you for today."
    );
  });
});

describe("the pocket after a swap", () => {
  const cowrie = {
    decimals: 6,
    mint: "cowmint",
    shell: "pink whelk",
    symbol: "COW",
  };

  it("holds a new shell, at what was given for it", () => {
    const after = afterBuy(newPocket(SEED), {
      at: 1000,
      floor: 20,
      lamports: SOL / 4,
      raw: "2500000000",
      target: 60,
      ware: cowrie,
    });

    expect(after.lamports).toBe(SEED - SOL / 4);
    expect(after.holdings).toEqual([holding()]);
    expect(worthOf(after)).toBe(SEED);
  });

  it("puts more of a shell with the rest, under the new floor and target", () => {
    const first: PocketState = {
      ...newPocket(SEED),
      holdings: [holding({ worth: SOL / 5 }), holding({ mint: "other" })],
    };

    const after = afterBuy(first, {
      at: 9000,
      floor: 10,
      lamports: SOL / 8,
      raw: "1000000000",
      target: 100,
      ware: cowrie,
    });

    expect(after.holdings).toEqual([
      holding({ mint: "other" }),
      holding({
        cost: SOL / 4 + SOL / 8,
        floor: 10,
        raw: "3500000000",
        target: 100,
        worth: SOL / 5 + SOL / 8,
      }),
    ]);
  });

  it("lets a shell go whole, for what it fetched", () => {
    const state: PocketState = {
      ...newPocket(SEED),
      holdings: [holding(), holding({ mint: "other" })],
    };

    const after = afterSale(state, "cowmint", SOL / 3);

    expect(after.lamports).toBe(SEED + SOL / 3);
    expect(after.holdings.map(({ mint }) => mint)).toEqual(["other"]);
  });
});

describe("what the pocket's shells are worth", () => {
  const state: PocketState = {
    ...newPocket(SEED),
    holdings: [holding(), holding({ mint: "unpriced", worth: 7 })],
  };

  it("is worked out from each one's price, counted in SOL", () => {
    // 2,500 coins at two cents is fifty dollars, which is half a SOL.
    const after = priced(
      state,
      new Map([["cowmint", { decimals: 6, usd: 0.02 }]]),
      100,
      5000
    );

    expect(after.holdings.map(({ worth }) => worth)).toEqual([SOL / 2, 7]);
    expect(after).toMatchObject({ pricedAt: 5000, solUsd: 100 });
  });

  it("stays as it was with no price for SOL", () => {
    expect(priced(state, new Map(), null, 5000)).toBe(state);
  });

  it("is what a shell has gained or lost of what it cost", () => {
    expect(gainOf({ cost: 100, worth: 150 })).toBeCloseTo(50, 10);
    expect(gainOf({ cost: 100, worth: 80 })).toBeCloseTo(-20, 10);
    expect(gainOf({ cost: 0, worth: 80 })).toBe(0);
  });
});

describe("when the turtle takes a shell back unasked", () => {
  it("is when it has fallen to its floor or climbed to its target", () => {
    const fallen = holding({ mint: "fallen", worth: SOL / 5 });
    const risen = holding({ mint: "risen", worth: (SOL * 2) / 5 });
    const steady = holding({ mint: "steady", worth: (SOL * 2) / 5 - 1 });
    const dipped = holding({ mint: "dipped", worth: SOL / 5 + 1 });

    const state: PocketState = {
      ...newPocket(SEED),
      holdings: [fallen, steady, risen, dipped],
    };

    expect(exitsDue(state)).toEqual([
      { cause: "floor", holding: fallen },
      { cause: "target", holding: risen },
    ]);
  });
});

describe("sand dollars", () => {
  it("are SOL, told to a few places", () => {
    expect(sandDollars(SOL / 4)).toBe(0.25);
    expect(sandDollars(123_456_789)).toBe(0.123);
    expect(sandDollars(5 * SOL)).toBe(5);
  });

  it("are what dollars come to at what SOL is worth", () => {
    expect(inSandDollars(1_000_000, 50)).toBe(20_000);
    expect(inSandDollars(1_000_000, 0)).toBe(0);
  });
});

/** A sale Kotako asked for, with some things changed. */
const told = (change: Partial<TradeTold>): TradeTold => ({
  cause: "asked",
  cost: null,
  floor: null,
  lamports: SOL / 4,
  shell: "pink whelk",
  side: "sell",
  target: null,
  trouble: null,
  ...change,
});

describe("what is told of a swap", () => {
  it("is what was given for a shell, and when the turtle will take it back", () => {
    expect(newsOfTrade(told({ floor: 20, side: "buy", target: 60 }))).toEqual({
      aside:
        "The turtle will take it back if it falls 20% under that or climbs 60% over it.",
      text: "Kotako gave the turtle 0.25 sand dollars for the pink whelk.",
    });
    expect(newsOfTrade(told({ side: "buy" })).aside).toBe(
      "The turtle will take it back if it falls 0% under that or climbs 0% over it."
    );
  });

  it("is what a shell fetched, and how Kotako came out of it", () => {
    expect(newsOfTrade(told({ cost: SOL / 5 }))).toEqual({
      aside: "It cost you 0.2, so you came out 0.05 ahead.",
      text: "Kotako gave the turtle back the pink whelk for 0.25 sand dollars.",
    });
    expect(newsOfTrade(told({ cost: SOL / 2 })).aside).toBe(
      "It cost you 0.5, so you came out 0.25 behind."
    );
    expect(newsOfTrade(told({ cost: SOL / 4 })).aside).toBe(
      "It cost you 0.25, so you came out even."
    );
    expect(newsOfTrade(told({})).aside).toBe(
      "It cost you 0.25, so you came out even."
    );
  });

  it("says which of the two it was when the turtle took one back unasked", () => {
    expect(newsOfTrade(told({ cause: "floor", cost: SOL / 2 })).text).toBe(
      "The pink whelk Kotako held fell to its floor, and the turtle took it back for 0.25 sand dollars."
    );
    expect(newsOfTrade(told({ cause: "target", cost: SOL / 8 })).text).toBe(
      "The pink whelk Kotako held reached its target, and the turtle took it back for 0.25 sand dollars."
    );
  });

  it("says so when nothing changed hands", () => {
    expect(newsOfTrade(told({ lamports: null, trouble: "dear" }))).toEqual({
      text: "The turtle wanted too much for the pink whelk, and nothing changed hands.",
    });
    expect(newsOfTrade(told({ lamports: null, trouble: "unmade" })).text).toBe(
      "The turtle could not make the swap for the pink whelk, and nothing changed hands."
    );
    expect(newsOfTrade(told({ lamports: null })).text).toBe(
      "The turtle could not make the swap for the pink whelk, and nothing changed hands."
    );
  });
});

/** A swap as it is kept, with some things changed. */
const row = (change: Partial<TradeRow> = {}): TradeRow => ({
  at: 5000,
  cause: "asked",
  cost: null,
  day: 3,
  decimals: 6,
  done_at: 7000,
  floor: 20,
  id: 1,
  lamports: SOL / 4,
  mint: "cowmint",
  practice: 1,
  raw: "2500000000",
  real_at: 6000,
  shell: "pink whelk",
  side: "buy",
  signature: null,
  size: "middle",
  status: "made",
  symbol: "COW",
  target: 60,
  trouble: null,
  why: "more and more are after it",
  ...change,
});

describe("a swap as it is told, from how it is kept", () => {
  it("is what changed hands, for one that was made", () => {
    expect(tradeToldOf(row())).toEqual({
      cause: "asked",
      cost: null,
      floor: 20,
      lamports: SOL / 4,
      shell: "pink whelk",
      side: "buy",
      target: 60,
      trouble: null,
    });
  });

  it("is nothing changing hands, for one that was not", () => {
    expect(
      tradeToldOf(row({ lamports: null, status: "failed", trouble: "dear" }))
    ).toMatchObject({ lamports: null, trouble: "dear" });
  });
});

describe("the pocket for anyone to read", () => {
  const state: PocketState = {
    ...pocketWith(["one"], newPocket(4 * SOL)),
    holdings: [holding({ worth: SOL / 2 })],
  };

  const page = pageOf(SETTINGS, {
    line: [
      { lamports: SEED, real_at: 1000 },
      { lamports: SEED + SOL / 4, real_at: 2000 },
    ],
    state,
    totals: { losses: 1, made: 5, realised: SOL / 10, wins: 2 },
    trades: [
      row({ cost: SOL / 5, floor: null, id: 2, side: "sell", target: null }),
      row(),
      row({
        done_at: null,
        id: 3,
        lamports: null,
        practice: 0,
        raw: null,
        status: "failed",
        trouble: "unmade",
      }),
    ],
  });

  it("says what it began with, what it holds and what it comes to, in SOL", () => {
    expect(page).toMatchObject({
      losses: 1,
      made: 5,
      open: 0.25,
      practice: true,
      realised: 0.1,
      seed: 5,
      sol: 4,
      wins: 2,
      worth: 4.5,
    });
    expect(page.held).toEqual([
      {
        boughtAt: 1000,
        cost: 0.25,
        floor: 20,
        mint: "cowmint",
        shell: "pink whelk",
        symbol: "COW",
        target: 60,
        worth: 0.5,
      },
    ]);
    expect(page.line).toEqual([
      { at: 1000, worth: 5 },
      { at: 2000, worth: 5.25 },
    ]);
  });

  it("shows each of the turtle's shells as the coin it is", () => {
    expect(page.carried).toEqual([
      { mint: "one", shell: shellNameOf("one"), symbol: "ONE" },
    ]);
  });

  it("lists each swap with what changed hands and why", () => {
    expect(page.trades[0]).toEqual({
      at: 7000,
      cause: "asked",
      coins: 2500,
      cost: 0.2,
      floor: null,
      id: 2,
      made: true,
      mint: "cowmint",
      practice: true,
      shell: "pink whelk",
      side: "sell",
      signature: null,
      sol: 0.25,
      symbol: "COW",
      target: null,
      why: "more and more are after it",
    });
    expect(page.trades[1]).toMatchObject({
      cost: null,
      side: "buy",
      sol: 0.25,
    });
    expect(page.trades[2]).toMatchObject({
      at: 6000,
      coins: null,
      cost: null,
      made: false,
      practice: false,
      sol: null,
    });
  });
});

describe("the pocket as Kotako is told of it", () => {
  const state: PocketState = {
    ...pocketWith(["one"], newPocket(4 * SOL)),
    holdings: [holding({ worth: SOL / 2 })],
    solUsd: 100,
  };

  it("is what is loose and what is held, anywhere but at the Pass", () => {
    expect(pocketSeen(state, SETTINGS, null, false)).toEqual({
      held: [
        { cost: 0.25, floor: 20, shell: "pink whelk", target: 60, worth: 0.5 },
      ],
      looked: false,
      loose: 4,
      turtle: null,
      worth: 4.5,
    });
  });

  it("has the turtle and what it carries, at the Pass, with no name but the shell's", () => {
    const seen = pocketSeen(
      state,
      SETTINGS,
      { readyInSeconds: 90, tradesToday: 1 },
      true
    );

    expect(seen.turtle).toEqual({
      light: false,
      readyInSeconds: 90,
      sizes: { full: 0.45, middle: 0.225, small: 0.113 },
      tradesLeft: 3,
      wares: [
        {
          depth: 10_000,
          h1: 1,
          h24: 10,
          h6: -2,
          holderChange: 0.5,
          holders: 30_000,
          netBuyers: 40,
          shell: shellNameOf("one"),
          traded: 5000,
        },
      ],
    });
    expect(JSON.stringify(seen)).not.toContain("ONE");
    expect(JSON.stringify(seen)).not.toContain('"one"');
  });

  it("says when the pocket is too light, and when the day's swaps are done", () => {
    const light = pocketSeen(
      newPocket(SOL / 2),
      SETTINGS,
      { readyInSeconds: 0, tradesToday: 9 },
      true
    );

    expect(light.turtle).toMatchObject({
      light: true,
      tradesLeft: 0,
      wares: [],
    });
  });
});
