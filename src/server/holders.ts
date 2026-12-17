import {
  WALLET_MESSAGE,
  ageFor,
  kindFor,
  wordsToSign,
} from "../world/holder.ts";
import type { WalletAsk, WornHolder } from "../world/holder.ts";
import { REAL_DAY_MS } from "./budget.ts";
import { isText, readRecord } from "./json.ts";
import {
  SYSTEM_PROGRAM,
  addressBytes,
  isWalletAddress,
} from "./solana/address.ts";
import { decodeBase58 } from "./solana/base58.ts";
import { markOf, same } from "./visitors.ts";

/**
 * What the server makes of a holder's wallet: whether it is the visitor's,
 * which they show by signing some words with it, and how long it has held
 * the reef's coin. Nothing is ever asked of a wallet but those words. No
 * transaction is made here, and nothing in a wallet can be moved.
 */

/** How long a page may go on showing its pass before the wallet signs again. */
export const PASS_LASTS_MS = 30 * REAL_DAY_MS;

/** How long what was read of a wallet is good for, while its fish is about. */
export const HELD_FRESH_MS = 5 * 60 * 1000;

/** How long it is good for when its holder has only now signed, and may have bought. */
export const HELD_SIGNED_MS = 20 * 1000;

/** How long a wallet is kept account of once its holder has stopped coming. */
export const HELD_KEPT_MS = 180 * REAL_DAY_MS;

/** How long someone has to leave between one wallet that has to be read and the next. */
export const WALLET_REST_MS = 5000;

/** How long is left between one wallet that is read by itself and the next. */
export const SWEEP_REST_MS = 10_000;

/**
 * How much of the most it has held a wallet may be down by without that
 * counting as having sold: one percent, for what is lost to rounding.
 */
const SOLD_SHARE = 0.01;

/** The longest a pass or a signature that is read may be. */
const LONGEST = 200;

/** How many bytes a signature is. */
const SIGNATURE_BYTES = 64;

/** What a page asked about a wallet, or null for anything else. */
export const readWalletAsk = (text: string): WalletAsk | null => {
  const asked = readRecord(text);

  if (asked === null || asked.type !== WALLET_MESSAGE) {
    return null;
  }

  const { address, do: what, pass, signature } = asked;

  if (what === "begin" || what === "forget") {
    return { do: what };
  }

  if (what === "again" && isText(pass) && pass.length <= LONGEST) {
    return { do: "again", pass };
  }

  const proves =
    what === "prove" &&
    isText(address) &&
    isText(signature) &&
    address.length <= LONGEST &&
    signature.length <= LONGEST;

  return proves ? { address, do: "prove", signature } : null;
};

/** Bytes in a buffer of their own, as the runtime's cryptography takes them. */
const owned = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new ArrayBuffer(bytes.length);
  new Uint8Array(copy).set(bytes);

  return copy;
};

/**
 * Whether a wallet signed the words it was given. The system's own address
 * is nobody's, and is one of the few that a signature can be made up for.
 */
export const hasSigned = async (
  address: string,
  signature: string,
  once: string
): Promise<boolean> => {
  const key = addressBytes(address);
  const signed = decodeBase58(signature);

  if (
    key === null ||
    signed === null ||
    signed.length !== SIGNATURE_BYTES ||
    address === SYSTEM_PROGRAM ||
    !isWalletAddress(address)
  ) {
    return false;
  }

  const lock = await crypto.subtle.importKey(
    "raw",
    owned(key),
    "Ed25519",
    false,
    ["verify"]
  );

  return await crypto.subtle.verify(
    "Ed25519",
    lock,
    owned(signed),
    new TextEncoder().encode(wordsToSign(address, once))
  );
};

const passMark = async (
  secret: string,
  address: string,
  until: number
): Promise<string> => await markOf(secret, `holder:${address}`, until);

/** What a page may show for a wallet for a while, in place of signing again. */
export const passFor = async (
  secret: string,
  address: string,
  real: number
): Promise<string> => {
  const until = real + PASS_LASTS_MS;

  return `${address}.${until}.${await passMark(secret, address, until)}`;
};

/** The wallet a pass is for, or null if it is not one of ours or has run out. */
export const openPass = async (
  secret: string,
  pass: string,
  real: number
): Promise<string | null> => {
  const [address = "", written = "", mark = "", ...rest] = pass.split(".");
  const until = Number(written);

  if (rest.length > 0 || !Number.isSafeInteger(until) || until <= real) {
    return null;
  }

  return same(mark, await passMark(secret, address, until)) ? address : null;
};

/**
 * Who a wallet's fish gets its colour from. It is made with the server's own
 * secret, as the largest holders' addresses are there for anyone to read,
 * and a colour worked out from an address alone would say whose fish it is.
 */
export const colouredBy = async (
  secret: string,
  address: string
): Promise<string> => await markOf(secret, `looks:${address}`, 0);

/** How many of an address's letters are said at either end of it. */
const SAID_OF_ADDRESS = 4;

/**
 * What the holder of an empty wallet is told. It says which account was
 * looked in, as a wallet may have several and sign with one that is empty.
 */
export const tellEmpty = (address: string): string =>
  `There is none of Kotako's coin in ${address.slice(0, SAID_OF_ADDRESS)}…${address.slice(-SAID_OF_ADDRESS)}. Pick the account that holds it in your wallet, and try again.`;

/** What is kept of a wallet that has been shown to be a visitor's. */
export interface Held {
  coins: number;
  /** The most it has held since it began to. */
  most: number;
  /** When it began to hold, as far as the reef has seen, in real time. */
  since: number;
  /** Whether the last reading had it down, which the next has to bear out. */
  falling: boolean;
}

/**
 * What is kept of a wallet once it has been read again, or null for one that
 * holds nothing any more. Buying more never makes a fish younger. Selling
 * does: it begins again from then. One low reading is not believed by
 * itself, since a server that has fallen behind gives them, so a wallet has
 * to be found down twice, and is taken to hold what it did until it is.
 *
 * Coins burned to plant something on the reef are not sold. `burning` is how
 * many may have been that the reef has yet to hear of.
 */
export const settleHeld = (
  kept: Held | null,
  coins: number,
  real: number,
  burning = 0
): Held | null => {
  if (kept === null) {
    return coins > 0
      ? { coins, falling: false, most: coins, since: real }
      : null;
  }

  if (coins >= kept.most * (1 - SOLD_SHARE) - burning) {
    return {
      ...kept,
      coins,
      falling: false,
      most: Math.max(kept.most, coins),
    };
  }

  return kept.falling
    ? settleHeld(null, coins, real)
    : { ...kept, falling: true };
};

/**
 * What is kept of a wallet once the reef has heard of a burn of its coins:
 * it is as old as it was, with that much less. Null if that was all of them.
 */
export const heldAfterBurn = (kept: Held, burned: number): Held | null => {
  const most = kept.most - burned;

  return most > 0
    ? { ...kept, coins: Math.min(kept.coins, most), falling: false, most }
    : null;
};

/** The holder a wallet makes of its visitor, or null for one with nothing in it. */
export const holderFrom = (
  held: Held | null,
  real: number
): WornHolder | null => {
  const kind = kindFor(held?.coins ?? 0);

  if (held === null || kind === null) {
    return null;
  }

  const days = Math.max(0, Math.floor((real - held.since) / REAL_DAY_MS));

  return { age: ageFor(days), coins: held.coins, days, kind };
};
