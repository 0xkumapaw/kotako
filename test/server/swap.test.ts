import { describe, expect, it } from "bun:test";

import { SOL_MINT, createMarket } from "../../src/server/jobs/market.ts";
import {
  BUY_LOSS_MOST,
  practiseBuy,
  practiseSale,
} from "../../src/server/jobs/swap.ts";
import { createFakeJupiter, emptyMarket } from "../fake-jupiter-api.ts";
import type { FakeCoin } from "../fake-jupiter-api.ts";

/**
 * A swap with the turtle, made for practice: the pretend Jupiter says what
 * it would fetch, and nothing is signed or sent.
 */

const COWRIE = "CowrieCowrieCowrieCowrieCowrieCowrieCowrie11";

const marketOf = (change: Partial<FakeCoin> = {}) => {
  const market = emptyMarket();
  market.coins = [
    { decimals: 6, mint: COWRIE, symbol: "COW", usd: 0.01, ...change },
  ];

  const ask = createMarket({
    key: null,
    send: createFakeJupiter(market),
    wait: () => Promise.resolve(),
  });

  return { ask, market };
};

const QUARTER_SOL = 250_000_000;

describe("a buy made for practice", () => {
  it("gives the sand dollars and takes what the market would give for them", async () => {
    const { ask, market } = marketOf();

    // A quarter of a SOL is twenty-five dollars, in coins of a cent.
    expect(await practiseBuy(ask, COWRIE, QUARTER_SOL)).toEqual({
      lamports: QUARTER_SOL,
      ok: true,
      raw: "2500000000",
    });
    expect(market.asked).toEqual([
      `/swap/v2/order?amount=${QUARTER_SOL}&inputMint=${SOL_MINT}&outputMint=${COWRIE}`,
    ]);
  });

  it("is not made when too much would be lost in the making", async () => {
    const { ask } = marketOf({ loss: BUY_LOSS_MOST + 0.01 });

    expect(await practiseBuy(ask, COWRIE, QUARTER_SOL)).toEqual({
      ok: false,
      trouble: "dear",
    });
  });

  it("is not made when the market will not say what it would fetch", async () => {
    const { ask } = marketOf({ stuck: true });

    expect(await practiseBuy(ask, COWRIE, QUARTER_SOL)).toEqual({
      ok: false,
      trouble: "unmade",
    });
  });
});

describe("a sale made for practice", () => {
  it("gives the whole shell back for whatever it fetches, at any loss", async () => {
    const { ask, market } = marketOf({ loss: 0.5 });

    // Twenty-five dollars of it, at half lost, is an eighth of a SOL.
    expect(await practiseSale(ask, COWRIE, "2500000000")).toEqual({
      lamports: 125_000_000,
      ok: true,
      raw: "2500000000",
    });
    expect(market.asked).toEqual([
      `/swap/v2/order?amount=2500000000&inputMint=${COWRIE}&outputMint=${SOL_MINT}`,
    ]);
  });

  it("is not made when the market will not say what it would fetch", async () => {
    const { ask } = marketOf({ stuck: true });

    expect(await practiseSale(ask, COWRIE, "2500000000")).toEqual({
      ok: false,
      trouble: "unmade",
    });
  });
});
