import { describe, expect, it } from "bun:test";

import type { Rpc } from "../../src/server/jobs/coin.ts";
import { SOL_MINT, createMarket } from "../../src/server/jobs/market.ts";
import {
  BARS,
  CARRIED_MOST,
  readListing,
  scan,
  whyNotListed,
  whyNotMint,
} from "../../src/server/jobs/scan.ts";
import type { Json, JsonObject } from "../../src/server/json.ts";
import { isList, isText } from "../../src/server/json.ts";
import {
  createFakeJupiter,
  emptyMarket,
  listingOf,
} from "../fake-jupiter-api.ts";
import type { FakeCoin, FakeMarket } from "../fake-jupiter-api.ts";

/**
 * The scan, which finds what the turtle may carry. The market is the
 * pretend Jupiter and Solana a few accounts made up here, so nothing leaves
 * the machine.
 */

const OLD_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const NEW_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

const coin = (symbol: string, change: Partial<FakeCoin> = {}): FakeCoin => ({
  decimals: 6,
  mint: `${symbol}mint`,
  symbol,
  usd: 0.01,
  ...change,
});

/** A coin's own account on Solana, as it is read out. */
const mintAccount = (info: JsonObject = {}, owner = OLD_PROGRAM): Json => ({
  data: {
    parsed: {
      info: {
        decimals: 6,
        freezeAuthority: null,
        mintAuthority: null,
        supply: "1000000000000",
        ...info,
      },
      type: "mint",
    },
    program: "spl-token",
  },
  owner,
});

/** A Solana that has an ordinary coin for every address but those it is given. */
const solanaWith = (odd: Record<string, Json> = {}) => {
  const asked: string[][] = [];

  const rpc: Rpc = (_method, params) => {
    const [mints] = params;
    const named = isList(mints) ? mints.filter((one) => isText(one)) : [];
    asked.push(named);

    return Promise.resolve({
      value: named.map((mint) =>
        mint in odd ? (odd[mint] ?? null) : mintAccount()
      ),
    });
  };

  return { asked, rpc };
};

const askOf = (market: FakeMarket) =>
  createMarket({
    key: null,
    send: createFakeJupiter(market),
    wait: () => Promise.resolve(),
  });

const marketOf = (coins: FakeCoin[], trending: string[] = []): FakeMarket => {
  const market = emptyMarket();
  market.coins = coins;
  market.lists = {
    toptraded: coins.map(({ mint }) => mint),
    toptrending: trending,
  };

  return market;
};

const scanOf = (market: FakeMarket, odd: Record<string, Json> = {}) => {
  const solana = solanaWith(odd);

  return {
    scanned: scan({
      ask: askOf(market),
      buyUsd: 50,
      never: ["OWNmint"],
      rpc: solana.rpc,
    }),
    solana,
  };
};

describe("a coin as the market lists it", () => {
  it("is read a field at a time, with nothing taken on trust", () => {
    const listed = readListing(listingOf(coin("COW")));

    expect(listed).toEqual({
      change: { h1: 1.5, h24: 12.5, h6: -3 },
      decimals: 6,
      flagged: false,
      governed: false,
      holderChange: 0.4,
      holders: 40_000,
      liquidityUsd: 2_000_000,
      marketCapUsd: 30_000_000,
      mint: "COWmint",
      netBuyers: 120,
      organic: 90,
      symbol: "COW",
      topHolders: 20,
      usd: 0.01,
      volumeUsd: 1_000_000,
    });
  });

  it("is nothing without an address, a price and a number of decimals", () => {
    expect(readListing("a coin")).toBeNull();
    expect(readListing({ decimals: 6, usdPrice: 1 })).toBeNull();
    expect(readListing({ id: "a", usdPrice: 1 })).toBeNull();
    expect(readListing({ decimals: 6, id: "a" })).toBeNull();
    expect(readListing({ decimals: 6, id: "a", usdPrice: 0 })).toBeNull();
  });

  it("makes do where the market left things out, and shows no odd ticker", () => {
    const bare = readListing({ decimals: 6, id: "a", usdPrice: 1 });

    const odd = readListing(
      listingOf(
        coin("COW", {
          listing: {
            audit: { isSus: true },
            freezeAuthority: "someone",
            symbol: "buy this now!",
          },
        })
      )
    );

    expect(bare).toMatchObject({
      change: { h1: null, h24: null, h6: null },
      holders: 0,
      liquidityUsd: 0,
      marketCapUsd: 0,
      netBuyers: null,
      organic: 0,
      symbol: null,
      topHolders: null,
      volumeUsd: 0,
    });
    expect(odd).toMatchObject({ flagged: true, governed: true, symbol: null });
    expect(
      readListing(listingOf(coin("COW", { listing: { symbol: 7 } })))?.symbol
    ).toBeNull();
  });
});

/** Why a coin listed with some things changed is not carried, if it is not. */
const listed = (listing: JsonObject) => {
  const read = readListing(listingOf(coin("COW", { listing })));

  if (read === null) {
    throw new Error("The listing could not be read.");
  }

  return whyNotListed(read);
};

/** Why a newer coin with one thing added to it is not carried. */
const added = (extension: Json) =>
  whyNotMint(mintAccount({ extensions: [extension] }, NEW_PROGRAM));

describe("what the market says of a coin", () => {
  it("lets a sound coin through", () => {
    expect(listed({})).toBeNull();
  });

  it("turns away each kind of coin that is not, with why", () => {
    expect(listed({ audit: { isSus: true, topHoldersPercentage: 20 } })).toBe(
      "the market has flagged it"
    );
    expect(listed({ mintAuthority: "someone" })).toBe(
      "more of it can be made, or it can be frozen"
    );
    expect(listed({ mcap: BARS.marketCapUsd - 1 })).toBe(
      "it is worth too little in all"
    );
    // A shallow market is no bar by itself: the quote sees to that.
    expect(listed({ liquidity: 1000, mcap: BARS.marketCapUsd })).toBeNull();
    // Nor is how few hold it, so long as they are not a few who hold most.
    expect(listed({ holderCount: 3 })).toBeNull();
    expect(listed({ audit: { topHoldersPercentage: 51 } })).toBe(
      "too much of it is in a few wallets"
    );
    expect(listed({ audit: {} })).toBe("too much of it is in a few wallets");
    expect(listed({ organicScore: BARS.organic - 1 })).toBe(
      "too little of its trading is real"
    );
  });
});

describe("what a coin says of itself on Solana", () => {
  it("lets through a plain coin, and a newer one that only names itself", () => {
    expect(whyNotMint(mintAccount())).toBeNull();
    expect(
      whyNotMint(
        mintAccount(
          {
            extensions: [
              { extension: "metadataPointer", state: {} },
              { extension: "tokenMetadata", state: {} },
            ],
          },
          NEW_PROGRAM
        )
      )
    ).toBeNull();
  });

  it("turns away what is no coin, or one somebody still has a hand on", () => {
    const unknown = "it is not a coin Solana knows";

    expect(whyNotMint(null)).toBe(unknown);
    expect(whyNotMint(mintAccount({}, "SomeOtherProgram"))).toBe(unknown);
    expect(whyNotMint({ data: { parsed: { info: {} } }, owner: 7 })).toBe(
      unknown
    );
    expect(
      whyNotMint({
        data: { parsed: { info: {}, type: "account" } },
        owner: OLD_PROGRAM,
      })
    ).toBe(unknown);
    expect(whyNotMint(mintAccount({ mintAuthority: "someone" }))).toBe(
      "more of it can be made"
    );
    expect(whyNotMint(mintAccount({ freezeAuthority: "someone" }))).toBe(
      "it can be frozen"
    );
  });

  it("turns away a coin with anything added that is not known to be harmless", () => {
    const odd = "it has something added that is not known";

    expect(added({ extension: "transferFeeConfig", state: {} })).toBe(odd);
    expect(added({ extension: "transferHook", state: {} })).toBe(odd);
    expect(added({ extension: "permanentDelegate", state: {} })).toBe(odd);
    expect(added({ state: {} })).toBe(odd);
    expect(added("pausable")).toBe(odd);
  });
});

describe("the scan", () => {
  it("carries what passes, most traded first, each once", async () => {
    const quiet = coin("QUIET", {
      listing: { stats24h: { buyVolume: 10, sellVolume: 10 } },
    });

    const busy = coin("BUSY");
    const market = marketOf([quiet, busy], [busy.mint, "nothing-there"]);
    const { scanned, solana } = scanOf(market);
    const { turned, wares } = await scanned;

    expect(wares.map(({ symbol }) => symbol)).toEqual(["BUSY", "QUIET"]);
    expect(wares[0]).not.toHaveProperty("flagged");
    expect(wares[0]).not.toHaveProperty("governed");
    expect(turned).toEqual([]);
    expect(solana.asked).toEqual([["BUSYmint", "QUIETmint"]]);
    // Each is tried for a sale back to SOL of what a full buy would be.
    expect(market.asked).toEqual([
      "/tokens/v2/toptraded/24h?limit=100",
      "/tokens/v2/toptrending/24h?limit=100",
      `/swap/v2/order?amount=5000000000&inputMint=BUSYmint&outputMint=${SOL_MINT}`,
      `/swap/v2/order?amount=5000000000&inputMint=QUIETmint&outputMint=${SOL_MINT}`,
    ]);
  });

  it("never carries SOL, the reef's own coin, or what the market speaks ill of", async () => {
    const market = marketOf([
      coin("SOL", { mint: SOL_MINT }),
      coin("OWN"),
      coin("SMALL", { listing: { mcap: 1000 } }),
    ]);

    const { scanned, solana } = scanOf(market);

    expect(await scanned).toEqual({ turned: [], wares: [] });
    expect(solana.asked).toEqual([]);
  });

  it("turns away what Solana speaks ill of, and what could not be sold back", async () => {
    const market = marketOf([
      coin("MINTED"),
      coin("GONE"),
      coin("STUCK", { stuck: true }),
      coin("LOSSY", { loss: 0.2 }),
      coin("FINE", { usd: 1e9 }),
    ]);

    const { scanned } = scanOf(market, {
      GONEmint: null,
      MINTEDmint: mintAccount({ mintAuthority: "someone" }),
    });

    const { turned, wares } = await scanned;

    expect(wares.map(({ symbol }) => symbol)).toEqual(["FINE"]);
    expect(turned).toEqual([
      { mint: "MINTEDmint", why: "more of it can be made" },
      { mint: "GONEmint", why: "it is not a coin Solana knows" },
      { mint: "STUCKmint", why: "it could not be sold back" },
      { mint: "LOSSYmint", why: "too much would be lost selling it back" },
    ]);
    // Even a coin too dear to hold a whole one of is tried with something.
    expect(market.asked.at(-1)).toBe(
      `/swap/v2/order?amount=1&inputMint=FINEmint&outputMint=${SOL_MINT}`
    );
  });

  it("carries a dozen at the most, and looks closely at no more than it must", async () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      coin(`C${index}`, {
        listing: { stats24h: { buyVolume: 1000 - index, sellVolume: 0 } },
      })
    );

    const market = marketOf(many);
    const { scanned, solana } = scanOf(market);
    const { wares } = await scanned;

    expect(wares).toHaveLength(CARRIED_MOST);
    expect(wares[0]?.symbol).toBe("C0");
    expect(solana.asked[0]).toHaveLength(CARRIED_MOST * 2);
    expect(
      market.asked.filter((path) => path.startsWith("/swap"))
    ).toHaveLength(CARRIED_MOST);
  });

  it("turns everything away when Solana's answer cannot be read", async () => {
    const market = marketOf([coin("COW")]);

    const { turned, wares } = await scan({
      ask: askOf(market),
      buyUsd: 50,
      never: [],
      rpc: () => Promise.resolve("not an answer"),
    });

    expect(wares).toEqual([]);
    expect(turned).toEqual([
      { mint: "COWmint", why: "it is not a coin Solana knows" },
    ]);
  });

  it("fails when the market's lists cannot be read at all", async () => {
    const market = marketOf([coin("COW")]);
    market.busy = ["/tokens"];

    await expect(scanOf(market).scanned).rejects.toThrow(
      "/tokens/v2/toptraded/24h: answered 429"
    );

    market.busy = [];
    market.garbled = '"no lists today"';

    expect(await scanOf(market).scanned).toEqual({ turned: [], wares: [] });
  });
});
