import type { Json } from "../json.ts";
import { isList, isNumber, isObject, isText } from "../json.ts";
import { COIN_PROGRAMS } from "../solana/tokens.ts";
import type { Rpc } from "./coin.ts";
import type { AskMarket } from "./market.ts";
import { SOL_MINT, quoteFor } from "./market.ts";

/**
 * The scan: finding what the turtle may carry. Code does it, and the mind
 * has no part in it. The market's own lists of what is traded most are
 * read, and a coin is carried only if it passes every check here: what the
 * market says of it, what the coin says of itself on Solana, and whether it
 * could be sold again at the size Kotako would buy. Nothing a visitor or
 * Kotako writes can add a coin, and a coin's own name never reaches the
 * mind.
 */

/** What a coin has to come to before the turtle will carry it. */
export const BARS = {
  /** What all of it has to be worth together, in dollars: its market cap. */
  marketCapUsd: 500_000,
  /** The most of it the ten largest wallets may hold, in percent. */
  topHoldersPercent: 50,
  /** The least the market's own score for honest trading may be, of 100. */
  organic: 60,
  /** The most that may be lost selling a full buy of it back, from 0 to 1. */
  loss: 0.03,
} as const;

/** How many shells the turtle carries at once. */
export const CARRIED_MOST = 12;

/** How many coins are looked at closely to find them. */
const LOOKED_AT_MOST = CARRIED_MOST * 2;

/** The lists that are read, each of the last day. */
const LISTS = ["toptraded", "toptrending"] as const;

/** How many of each list are asked for, which is all the market gives. */
const LIST_LENGTH = 100;

/** A coin's ticker as it may be shown: plain letters and digits, and few. */
const PLAIN_SYMBOL = /^[A-Za-z0-9]{1,10}$/u;

/** How a coin's price has moved, in percent, over each stretch of time. */
export interface Changes {
  h1: number | null;
  h6: number | null;
  h24: number | null;
}

/** A coin as the market lists it. */
export interface Listed {
  mint: string;
  /** Its ticker, where that is plain enough to show, and null where not. */
  symbol: string | null;
  decimals: number;
  /** What one is worth, in dollars. */
  usd: number;
  /** What all of it is worth together, in dollars. Nothing, where not known. */
  marketCapUsd: number;
  /** How deep its market is, in dollars. It is told, and is no bar. */
  liquidityUsd: number;
  /** How many wallets hold it. It is told, and is no bar. */
  holders: number;
  /** The market's score for how much of its trading is real, of 100. */
  organic: number;
  /** Whether the market has flagged it. */
  flagged: boolean;
  /** How much of it the ten largest wallets hold, in percent, if known. */
  topHolders: number | null;
  /** Whether the market says more of it can still be made, or it frozen. */
  governed: boolean;
  /** How much of it was traded in the last day, in dollars. */
  volumeUsd: number;
  change: Changes;
  /** How many more wallets bought it than sold it in the last day. */
  netBuyers: number | null;
  /** How the number of wallets holding it moved in the last day, in percent. */
  holderChange: number | null;
}

const numberOr = <Other>(value: Json | undefined, other: Other) =>
  isNumber(value) && Number.isFinite(value) ? value : other;

const under = (value: Json | undefined, name: string): Json | undefined =>
  isObject(value) ? value[name] : undefined;

/** One coin of a list, or null for anything that is not one. */
export const readListing = (listing: Json): Listed | null => {
  if (
    !isObject(listing) ||
    !isText(listing.id) ||
    !isNumber(listing.decimals) ||
    !isNumber(listing.usdPrice) ||
    listing.usdPrice <= 0
  ) {
    return null;
  }

  const day = listing.stats24h;
  const { audit, symbol } = listing;

  return {
    change: {
      h1: numberOr(under(listing.stats1h, "priceChange"), null),
      h24: numberOr(under(day, "priceChange"), null),
      h6: numberOr(under(listing.stats6h, "priceChange"), null),
    },
    decimals: listing.decimals,
    flagged: under(audit, "isSus") === true,
    governed: isText(listing.mintAuthority) || isText(listing.freezeAuthority),
    holderChange: numberOr(under(day, "holderChange"), null),
    holders: numberOr(listing.holderCount, 0),
    liquidityUsd: numberOr(listing.liquidity, 0),
    marketCapUsd: numberOr(listing.mcap, 0),
    mint: listing.id,
    netBuyers: numberOr(under(day, "numNetBuyers"), null),
    organic: numberOr(listing.organicScore, 0),
    symbol: isText(symbol) && PLAIN_SYMBOL.test(symbol) ? symbol : null,
    topHolders: numberOr(under(audit, "topHoldersPercentage"), null),
    usd: listing.usdPrice,
    volumeUsd:
      numberOr(under(day, "buyVolume"), 0) +
      numberOr(under(day, "sellVolume"), 0),
  };
};

/** Why the turtle will not carry a coin, from what the market says of it. */
export const whyNotListed = (listed: Listed): string | null => {
  if (listed.flagged) {
    return "the market has flagged it";
  }

  if (listed.governed) {
    return "more of it can be made, or it can be frozen";
  }

  // How deep its market is is not asked here: a coin too shallow to sell
  // a full buy of straight back is turned away by the quote, further on.
  if (listed.marketCapUsd < BARS.marketCapUsd) {
    return "it is worth too little in all";
  }

  // A coin nobody can say this of is not taken on trust.
  if (
    listed.topHolders === null ||
    listed.topHolders > BARS.topHoldersPercent
  ) {
    return "too much of it is in a few wallets";
  }

  return listed.organic < BARS.organic
    ? "too little of its trading is real"
    : null;
};

/**
 * What a newer coin may have added to it and still be carried: only what
 * says what it is called. Anything else can change what a holder has or
 * can do with it (a tax on moving it, a program run on every move, someone
 * who may take it back, a way to stop it moving), and a thing not known
 * here is not taken on trust.
 */
const HARMLESS = new Set(["metadataPointer", "tokenMetadata"]);

const PROGRAMS = new Set<string>(COIN_PROGRAMS);

/**
 * Why the turtle will not carry a coin, from what the coin's own account on
 * Solana says: who may make more of it, who may freeze it, and what has
 * been added to it. It is read from Solana and not taken from the market.
 */
export const whyNotMint = (account: Json | undefined): string | null => {
  const parsed = under(under(account, "data"), "parsed");
  const info = under(parsed, "info");
  const owner = under(account, "owner");

  if (
    !isObject(info) ||
    under(parsed, "type") !== "mint" ||
    !isText(owner) ||
    !PROGRAMS.has(owner)
  ) {
    return "it is not a coin Solana knows";
  }

  if (info.mintAuthority !== null) {
    return "more of it can be made";
  }

  if (info.freezeAuthority !== null) {
    return "it can be frozen";
  }

  const added = isList(info.extensions) ? info.extensions : [];

  const odd = added.find((one) => {
    const name = under(one, "extension");

    return !isText(name) || !HARMLESS.has(name);
  });

  return odd === undefined ? null : "it has something added that is not known";
};

/** A shell the turtle carries, as the reef keeps it. */
export type Ware = Omit<Listed, "flagged" | "governed">;

/** Why a coin that was looked at closely is not carried. */
export interface Turned {
  mint: string;
  why: string;
}

export interface ScanDoor {
  ask: AskMarket;
  rpc: Rpc;
  /** What a full buy would come to just now, in dollars. */
  buyUsd: number;
  /** Coins the turtle never carries, whatever is said of them. */
  never: readonly string[];
}

export interface Scanned {
  wares: Ware[];
  turned: Turned[];
}

const TEN = 10;

/** How much of a coin some dollars come to, in its smallest unit. */
const amountFor = (usd: number, { decimals, usd: each }: Listed): string =>
  BigInt(Math.max(1, Math.floor((usd / each) * TEN ** decimals))).toString();

/**
 * Why a coin could not be sold back at the size Kotako would buy, or null
 * if it could: a coin that can be bought and never sold has no way back to
 * SOL, and one whose market gives way under a full buy would lose too much.
 */
const whyNotSold = async (
  ask: AskMarket,
  listed: Listed,
  buyUsd: number
): Promise<string | null> => {
  try {
    const { loss } = await quoteFor(ask, {
      amount: amountFor(buyUsd, listed),
      from: listed.mint,
      to: SOL_MINT,
    });

    return loss > BARS.loss ? "too much would be lost selling it back" : null;
  } catch {
    return "it could not be sold back";
  }
};

/** Every coin on the market's lists, once each, most traded first. */
const readLists = async (ask: AskMarket): Promise<Listed[]> => {
  const found = new Map<string, Listed>();

  for (const list of LISTS) {
    // One after another: the market counts every question the reef asks.
    // oxlint-disable-next-line no-await-in-loop
    const answer = await ask(`/tokens/v2/${list}/24h?limit=${LIST_LENGTH}`);

    for (const listing of isList(answer) ? answer : []) {
      const listed = readListing(listing);

      if (listed !== null && !found.has(listed.mint)) {
        found.set(listed.mint, listed);
      }
    }
  }

  return [...found.values()].toSorted(
    (one, other) => other.volumeUsd - one.volumeUsd
  );
};

/**
 * Scans once: reads the market's lists, and gives back what the turtle may
 * carry, most traded first. It throws if the lists cannot be read. A coin
 * that cannot be checked is not carried.
 */
export const scan = async ({
  ask,
  rpc,
  buyUsd,
  never,
}: ScanDoor): Promise<Scanned> => {
  const barred = new Set([SOL_MINT, ...never]);

  const lists = await readLists(ask);

  const fit = lists
    .filter((listed) => !barred.has(listed.mint))
    .filter((listed) => whyNotListed(listed) === null)
    .slice(0, LOOKED_AT_MOST);

  const turned: Turned[] = [];
  const wares: Ware[] = [];

  if (fit.length === 0) {
    return { turned, wares };
  }

  const accounts = under(
    await rpc("getMultipleAccounts", [
      fit.map(({ mint }) => mint),
      { encoding: "jsonParsed" },
    ]),
    "value"
  );

  for (const [index, listed] of fit.entries()) {
    if (wares.length >= CARRIED_MOST) {
      break;
    }

    const why =
      whyNotMint(isList(accounts) ? accounts[index] : undefined) ??
      // One after another, as every question to the market is.
      // oxlint-disable-next-line no-await-in-loop
      (await whyNotSold(ask, listed, buyUsd));

    if (why === null) {
      const { flagged: _flagged, governed: _governed, ...ware } = listed;
      wares.push(ware);
    } else {
      turned.push({ mint: listed.mint, why });
    }
  }

  return { turned, wares };
};
