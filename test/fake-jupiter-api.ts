import type { Send } from "../src/server/jobs/coin.ts";
import { MARKET_URL, SOL_MINT } from "../src/server/jobs/market.ts";
import type { Json, JsonObject } from "../src/server/json.ts";

/**
 * A pretend Jupiter, for the tests to ask in place of the real one. It
 * answers the three things the reef asks of the market, in the forms the
 * real one answers in: what is traded most, what coins are worth, and what
 * one coin would fetch for another. Nothing leaves the machine.
 *
 * It only proves our own logic. Its answers were set out from Jupiter's
 * docs and from what the real one said when it was asked by hand, so it
 * cannot show that Jupiter itself goes on behaving like this.
 */

/** One coin as the pretend market knows it. */
export interface FakeCoin {
  mint: string;
  symbol: string;
  decimals: number;
  /** What one is worth, in dollars. */
  usd: number;
  /** How much of a swap into it or out of it is lost, from 0 to 1. */
  loss?: number;
  /** Whether no swap of it can be made at all. */
  stuck?: boolean;
  /** What is laid over its listing, a field at a time. */
  listing?: JsonObject;
}

export interface FakeMarket {
  /** What SOL is worth, in dollars. */
  solUsd: number;
  coins: FakeCoin[];
  /** Which coins are on each list, by their addresses, in order. */
  lists: Record<string, string[]>;
  /** Every path it was asked, oldest first. */
  asked: string[];
  /** The key each question came with, oldest first. */
  keys: (string | null)[];
  /** The beginnings of paths it is too busy to answer. */
  busy: string[];
  /** What it says in place of an answer, to every question, if anything. */
  garbled: string | null;
}

const SOL_DECIMALS = 9;
const TEN = 10;
const PERCENT = 100;

/** A pretend market with nothing in it and SOL at a hundred dollars. */
export const emptyMarket = (): FakeMarket => ({
  asked: [],
  busy: [],
  coins: [],
  garbled: null,
  keys: [],
  lists: {},
  solUsd: 100,
});

/** A coin that passes every check the scan makes of a listing. */
export const listingOf = (coin: FakeCoin): JsonObject => ({
  audit: { devMints: 1, topHoldersPercentage: 20 },
  decimals: coin.decimals,
  holderCount: 40_000,
  icon: "https://example.test/icon.webp",
  id: coin.mint,
  liquidity: 2_000_000,
  mcap: 30_000_000,
  name: `The ${coin.symbol} coin`,
  organicScore: 90,
  organicScoreLabel: "high",
  stats1h: { priceChange: 1.5 },
  stats24h: {
    buyVolume: 600_000,
    holderChange: 0.4,
    numNetBuyers: 120,
    priceChange: 12.5,
    sellVolume: 400_000,
  },
  stats6h: { priceChange: -3 },
  symbol: coin.symbol,
  tokenProgram: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  usdPrice: coin.usd,
  ...coin.listing,
});

interface Side {
  usd: number;
  decimals: number;
  loss: number;
  stuck: boolean;
}

const sideOf = (market: FakeMarket, mint: string): Side | null => {
  if (mint === SOL_MINT) {
    return {
      decimals: SOL_DECIMALS,
      loss: 0,
      stuck: false,
      usd: market.solUsd,
    };
  }

  const coin = market.coins.find((one) => one.mint === mint);

  return coin === undefined
    ? null
    : {
        decimals: coin.decimals,
        loss: coin.loss ?? 0,
        stuck: coin.stuck ?? false,
        usd: coin.usd,
      };
};

const refused = (error: string, status = 400): Response =>
  Response.json({ error }, { status });

/** A quote, worked out from what each side is worth and what is lost. */
const quote = (market: FakeMarket, asked: URLSearchParams): Response => {
  const from = sideOf(market, asked.get("inputMint") ?? "");
  const to = sideOf(market, asked.get("outputMint") ?? "");
  const amount = Number(asked.get("amount") ?? "0");

  if (from === null || to === null) {
    return refused("inputMint or outputMint is not a valid token mint");
  }

  if (from.stuck || to.stuck || amount <= 0) {
    return refused("Failed to get quotes");
  }

  const loss = Math.max(from.loss, to.loss);
  const inUsd = (amount / TEN ** from.decimals) * from.usd;
  const outUsd = inUsd * (1 - loss);

  return Response.json({
    inAmount: String(amount),
    inUsdValue: inUsd,
    mode: "ultra",
    outAmount: String(Math.floor((outUsd / to.usd) * TEN ** to.decimals)),
    outUsdValue: outUsd,
    priceImpact: -loss * PERCENT,
    router: "metis",
    swapMode: "ExactIn",
    transaction: null,
  });
};

const prices = (market: FakeMarket, asked: URLSearchParams): Response => {
  const answer: JsonObject = {};

  for (const mint of (asked.get("ids") ?? "").split(",")) {
    const side = sideOf(market, mint);

    if (side !== null) {
      answer[mint] = {
        blockId: 1,
        createdAt: "2026-01-01T00:00:00Z",
        decimals: side.decimals,
        liquidity: 1_000_000,
        priceChange24h: 0,
        usdPrice: side.usd,
      };
    }
  }

  return Response.json(answer);
};

const LIST = /^\/tokens\/v2\/(?<list>[a-z]+)\/24h$/u;

const listed = (market: FakeMarket, list: string): Response => {
  const mints = market.lists[list] ?? [];

  const listings: Json[] = mints.flatMap((mint) => {
    const coin = market.coins.find((one) => one.mint === mint);

    return coin === undefined ? [] : [listingOf(coin)];
  });

  return Response.json(listings);
};

const answerTo = (market: FakeMarket, url: URL): Response => {
  if (url.pathname === "/swap/v2/order") {
    return quote(market, url.searchParams);
  }

  if (url.pathname === "/price/v3") {
    return prices(market, url.searchParams);
  }

  const list = LIST.exec(url.pathname)?.groups?.list;

  return list === undefined ? refused("Not found", 404) : listed(market, list);
};

/** A way to the pretend market, which keeps a note of what it was asked. */
export const createFakeJupiter =
  (market: FakeMarket): Send =>
  (address, init) => {
    const url = new URL(address);
    const path = `${url.pathname}${url.search}`;
    market.asked.push(path);
    market.keys.push(new Headers(init.headers).get("x-api-key"));

    if (!address.startsWith(MARKET_URL)) {
      return Promise.resolve(refused("Not the market", 404));
    }

    if (market.garbled !== null) {
      return Promise.resolve(new Response(market.garbled));
    }

    if (market.busy.some((start) => path.startsWith(start))) {
      return Promise.resolve(
        new Response("[API Gateway] Too many requests.", { status: 429 })
      );
    }

    return Promise.resolve(answerTo(market, url));
  };
