import type { Json } from "../json.ts";
import { isNumber, isObject, isText, readJson } from "../json.ts";
import type { Send } from "./coin.ts";

/**
 * The market the turtle's shells come from: Jupiter, which says what coins
 * on Solana are traded, what each is worth and what one would fetch for
 * another. Everything here only asks. Nothing is signed or sent, and none of
 * it is told to Kotako as it comes: a coin's name is a stranger's words, and
 * the mind is shown a shell and some numbers.
 */

/** Where Jupiter is asked. */
export const MARKET_URL = "https://api.jup.ag";

/** SOL, as a coin among the others: what the pocket's worth is counted in. */
export const SOL_MINT = "So11111111111111111111111111111111111111112";

/**
 * How long is left between one question and the next. Jupiter answers
 * anyone one question every two seconds without a key, and all of the
 * reef's questions are counted together.
 */
export const MARKET_GAP_MS = 2200;

/** How long one question may take. */
const ASK_LIMIT_MS = 15_000;

/** Waits a while. Tests give one that does not. */
export type Wait = (ms: number) => Promise<void>;

/** Asks the market one thing by its path, and gives back its answer or throws. */
export type AskMarket = (path: string) => Promise<Json>;

export interface MarketDoor {
  /** How the market is reached. Tests give their own. */
  send?: Send;
  /** The reef's key for it, if it has one: without, it is asked more slowly. */
  key: string | null;
  wait: Wait;
  gapMs?: number;
}

/** The part of a path that says what was asked, without what was asked of it. */
const nameOf = (path: string): string => path.split("?")[0] ?? path;

/**
 * A way to ask the market that leaves a gap after every question, however
 * it went, so that questions asked one after another never come too fast.
 */
export const createMarket =
  ({ send = fetch, key, wait, gapMs = MARKET_GAP_MS }: MarketDoor): AskMarket =>
  async (path) => {
    try {
      const response = await send(`${MARKET_URL}${path}`, {
        headers: key === null ? {} : { "x-api-key": key },
        method: "GET",
        signal: AbortSignal.timeout(ASK_LIMIT_MS),
      });

      const answer = readJson(await response.text());

      if (!response.ok || answer === undefined) {
        const said =
          isObject(answer) && isText(answer.error)
            ? answer.error
            : `answered ${response.status}`;

        throw new Error(`${nameOf(path)}: ${said}`);
      }

      return answer;
    } finally {
      await wait(gapMs);
    }
  };

/** What one coin would fetch for another. */
export interface Quote {
  /** How much comes back, in the smallest unit of what is got. */
  out: string;
  /**
   * How much of what goes in is lost on the way, from 0 to 1: what the swap
   * moves the price by, and what is taken in fees.
   */
  loss: number;
}

export interface Swap {
  /** The coin given. */
  from: string;
  /** The coin got. */
  to: string;
  /** How much is given, in its smallest unit. */
  amount: string;
}

const PERCENT = 100;

/** A whole number written out in digits, as an amount is. */
const AMOUNT = /^[1-9]\d*$/u;

/**
 * How much of a swap is lost, from what its quote says. It is the larger of
 * two readings: how far the swap moves the price, and how far what comes
 * back falls short of what went in, both counted in dollars. A quote that
 * gives neither says nothing of the loss, and is no quote.
 */
const lossOf = (answer: Json): number | null => {
  if (!isObject(answer)) {
    return null;
  }

  const { inUsdValue, outUsdValue, priceImpact } = answer;
  const moved = isNumber(priceImpact) ? Math.abs(priceImpact) / PERCENT : null;

  const short =
    isNumber(inUsdValue) && isNumber(outUsdValue) && inUsdValue > 0
      ? Math.max(0, 1 - outUsdValue / inUsdValue)
      : null;

  return moved === null && short === null
    ? null
    : Math.max(moved ?? 0, short ?? 0);
};

/**
 * Asks what one coin would fetch for another, without anything being
 * swapped. It throws if the market will not say: when there is no way to
 * make the swap, and when its answer cannot be made sense of.
 */
export const quoteFor = async (
  ask: AskMarket,
  { from, to, amount }: Swap
): Promise<Quote> => {
  const asked = new URLSearchParams({
    amount,
    inputMint: from,
    outputMint: to,
  });

  const answer = await ask(`/swap/v2/order?${asked.toString()}`);
  const out = isObject(answer) ? answer.outAmount : undefined;
  const loss = lossOf(answer);

  if (!isText(out) || !AMOUNT.test(out) || loss === null) {
    throw new Error("/swap/v2/order: the quote could not be read.");
  }

  return { loss, out };
};

/** What one of a coin is worth, and how finely it is divided. */
export interface Priced {
  /** What one whole coin is worth, in dollars. */
  usd: number;
  decimals: number;
}

/** How many coins the market will price in one question. */
export const PRICES_MOST = 50;

/**
 * What each of some coins is worth, by its address. A coin the market has
 * no sure price for is left out, and so is anything asked for past the most
 * it will price at once.
 */
export const readPrices = async (
  ask: AskMarket,
  mints: readonly string[]
): Promise<Map<string, Priced>> => {
  const prices = new Map<string, Priced>();
  const asked = [...new Set(mints)].slice(0, PRICES_MOST);

  if (asked.length === 0) {
    return prices;
  }

  const answer = await ask(`/price/v3?ids=${asked.join(",")}`);

  for (const mint of asked) {
    const priced = isObject(answer) ? answer[mint] : undefined;

    if (
      isObject(priced) &&
      isNumber(priced.usdPrice) &&
      priced.usdPrice > 0 &&
      isNumber(priced.decimals)
    ) {
      prices.set(mint, { decimals: priced.decimals, usd: priced.usdPrice });
    }
  }

  return prices;
};
