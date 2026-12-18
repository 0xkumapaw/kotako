import type { AskMarket } from "./market.ts";
import { SOL_MINT, quoteFor } from "./market.ts";

/**
 * Making a swap with the turtle. For now every swap is for practice: the
 * market is asked what the swap would fetch at that moment, and the pocket
 * is changed by exactly that, with nothing signed and nothing sent. What a
 * real swap would lose to the price moving under it is in the answer. What
 * it would pay Solana to be sent is not, and is small.
 */

/** The most of a buy that may be lost in the making of it, from 0 to 1. */
export const BUY_LOSS_MOST = 0.03;

/** How a swap went: what changed hands, or why nothing did. */
export type Fill =
  | {
      ok: true;
      /** The sand dollars given or got, in lamports. */
      lamports: number;
      /** How much of the shell was got or given, in its smallest unit. */
      raw: string;
    }
  | { ok: false; trouble: "dear" | "unmade" };

/**
 * Buys some of a shell for so many lamports, for practice. A buy that would
 * lose too much in the making is not made: the market is too thin for it
 * just then.
 */
export const practiseBuy = async (
  ask: AskMarket,
  mint: string,
  lamports: number
): Promise<Fill> => {
  try {
    const { loss, out } = await quoteFor(ask, {
      amount: String(lamports),
      from: SOL_MINT,
      to: mint,
    });

    return loss > BUY_LOSS_MOST
      ? { ok: false, trouble: "dear" }
      : { lamports, ok: true, raw: out };
  } catch {
    return { ok: false, trouble: "unmade" };
  }
};

/**
 * Sells all of a shell back, for practice, for whatever it fetches. A sale
 * is a way out, so it is made at any price the market gives.
 */
export const practiseSale = async (
  ask: AskMarket,
  mint: string,
  raw: string
): Promise<Fill> => {
  try {
    const { out } = await quoteFor(ask, {
      amount: raw,
      from: mint,
      to: SOL_MINT,
    });

    return { lamports: Number(out), ok: true, raw };
  } catch {
    return { ok: false, trouble: "unmade" };
  }
};
