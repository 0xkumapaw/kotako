import { describe, expect, it } from "bun:test";

import {
  MARKET_GAP_MS,
  PRICES_MOST,
  SOL_MINT,
  createMarket,
  quoteFor,
  readPrices,
} from "../../src/server/jobs/market.ts";
import type { AskMarket } from "../../src/server/jobs/market.ts";
import type { Json } from "../../src/server/json.ts";
import { createFakeJupiter, emptyMarket } from "../fake-jupiter-api.ts";
import type { FakeMarket } from "../fake-jupiter-api.ts";

/**
 * Asking the market. It is the pretend Jupiter that answers, so nothing
 * here leaves the machine.
 */

const COWRIE = "CowrieCowrieCowrieCowrieCowrieCowrieCowrie11";

/** A market with one coin in it, worth a cent, and SOL at a hundred dollars. */
const marketWith = (change: Partial<FakeMarket["coins"][number]> = {}) => {
  const market = emptyMarket();
  market.coins = [
    { decimals: 6, mint: COWRIE, symbol: "COW", usd: 0.01, ...change },
  ];

  return market;
};

/** A way to ask it that waits for nothing, and says how long it was told to. */
const asking = (market: FakeMarket, key: string | null = null) => {
  const waits: number[] = [];

  const ask = createMarket({
    key,
    send: createFakeJupiter(market),
    wait: (ms) => {
      waits.push(ms);

      return Promise.resolve();
    },
  });

  return { ask, waits };
};

/** A market that says one thing whatever it is asked. */
const saying =
  (answer: Json): AskMarket =>
  () =>
    Promise.resolve(answer);

const HALF_A_SOL = "500000000";

describe("asking the market", () => {
  it("leaves a gap after every question, however it went", async () => {
    const market = marketWith();
    market.busy = ["/price"];
    const { ask, waits } = asking(market, "a-key");

    await ask(
      `/swap/v2/order?inputMint=${SOL_MINT}&outputMint=${COWRIE}&amount=1`
    );

    expect(waits).toEqual([MARKET_GAP_MS]);
    expect(market.keys).toEqual(["a-key"]);
    await expect(ask("/price/v3?ids=x")).rejects.toThrow(
      "/price/v3: answered 429"
    );
    expect(waits).toEqual([MARKET_GAP_MS, MARKET_GAP_MS]);
  });

  it("asks with no key where the reef has none, and says why it was refused", async () => {
    const market = marketWith({ stuck: true });
    const { ask } = asking(market);

    await expect(
      ask(`/swap/v2/order?inputMint=${SOL_MINT}&outputMint=${COWRIE}&amount=5`)
    ).rejects.toThrow("/swap/v2/order: Failed to get quotes");
    expect(market.keys).toEqual([null]);

    market.garbled = "<html>not an answer</html>";
    await expect(ask("/price/v3?ids=x")).rejects.toThrow(
      "/price/v3: answered 200"
    );
  });

  it("asks the real market unless it is given another way", () => {
    expect(
      createMarket({ key: null, wait: () => Promise.resolve() })
    ).toBeFunction();
  });
});

describe("what one coin would fetch for another", () => {
  it("is how much comes back, and how much is lost on the way", async () => {
    const { ask } = asking(marketWith({ loss: 0.02 }));

    const quote = await quoteFor(ask, {
      amount: HALF_A_SOL,
      from: SOL_MINT,
      to: COWRIE,
    });

    // Half a SOL is fifty dollars, less two percent, in coins of a cent.
    expect(quote.out).toBe("4900000000");
    expect(quote.loss).toBeCloseTo(0.02, 10);
  });

  it("takes the larger of what the price moves by and what falls short", async () => {
    const moved = await quoteFor(saying({ outAmount: "10", priceImpact: -4 }), {
      amount: "1",
      from: SOL_MINT,
      to: COWRIE,
    });

    const short = await quoteFor(
      saying({
        inUsdValue: 100,
        outAmount: "10",
        outUsdValue: 90,
        priceImpact: 1,
      }),
      { amount: "1", from: SOL_MINT, to: COWRIE }
    );

    const better = await quoteFor(
      saying({ inUsdValue: 100, outAmount: "10", outUsdValue: 101 }),
      { amount: "1", from: SOL_MINT, to: COWRIE }
    );

    expect(moved.loss).toBeCloseTo(0.04, 10);
    expect(short.loss).toBeCloseTo(0.1, 10);
    expect(better.loss).toBe(0);
  });

  it("is no quote when it cannot be made sense of", async () => {
    const swap = { amount: "1", from: SOL_MINT, to: COWRIE };
    const unread = "/swap/v2/order: the quote could not be read.";

    await expect(quoteFor(saying("nothing"), swap)).rejects.toThrow(unread);
    await expect(quoteFor(saying({ outAmount: "10" }), swap)).rejects.toThrow(
      unread
    );
    await expect(
      quoteFor(saying({ inUsdValue: 0, outAmount: "10", outUsdValue: 1 }), swap)
    ).rejects.toThrow(unread);
    await expect(
      quoteFor(saying({ outAmount: "0", priceImpact: 1 }), swap)
    ).rejects.toThrow(unread);
    await expect(
      quoteFor(saying({ outAmount: 10, priceImpact: 1 }), swap)
    ).rejects.toThrow(unread);
  });
});

describe("what coins are worth", () => {
  it("is each one's price and how finely it is divided, by its address", async () => {
    const market = marketWith();
    const { ask } = asking(market);
    const prices = await readPrices(ask, [SOL_MINT, COWRIE, COWRIE, "unknown"]);

    expect([...prices]).toEqual([
      [SOL_MINT, { decimals: 9, usd: 100 }],
      [COWRIE, { decimals: 6, usd: 0.01 }],
    ]);
    expect(market.asked).toEqual([
      `/price/v3?ids=${SOL_MINT},${COWRIE},unknown`,
    ]);
  });

  it("asks nothing for no coins, and for no more than the market will price", async () => {
    const market = marketWith();
    const { ask } = asking(market);

    const many = Array.from(
      { length: PRICES_MOST + 5 },
      (_, index) => `mint${index}`
    );

    const none = await readPrices(ask, []);

    expect(none.size).toBe(0);
    expect(market.asked).toEqual([]);

    await readPrices(ask, many);

    expect(market.asked[0]?.split(",")).toHaveLength(PRICES_MOST);
  });

  it("leaves out what has no price that can be read", async () => {
    const prices = await readPrices(
      saying({
        free: { decimals: 6, usdPrice: 0 },
        odd: { decimals: "six", usdPrice: 1 },
        text: "one dollar",
      }),
      ["free", "odd", "text"]
    );

    const unread = await readPrices(saying(null), ["free"]);

    expect(prices.size).toBe(0);
    expect(unread.size).toBe(0);
  });
});
