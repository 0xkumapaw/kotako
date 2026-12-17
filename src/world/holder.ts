/**
 * The fish a holder of the reef's coin swims as. A visitor who shows that a
 * wallet is theirs swims as a fish that goes by how much of the coin is in
 * it, and that fish gets older the longer the coin is held.
 *
 * Everyone watching sees what kind of fish it is and how old it has got, and
 * never whose wallet it is or what is in it. Kotako is told no more than it
 * would see: a parrotfish, a manta. It is never told of the coin.
 */

/** What a holder may swim as, from the least held to the most. */
export const HOLDER_KINDS = [
  "reef_fish",
  "parrotfish",
  "manta",
  "whale_shark",
] as const;

export type HolderKind = (typeof HOLDER_KINDS)[number];

/** Whether a word from outside names a kind of holder's fish. */
export const isHolderKind = (value: string): value is HolderKind =>
  HOLDER_KINDS.some((kind) => kind === value);

/** The least of the coin that has to be held to swim as each kind. */
export const HOLDS_LEAST: Readonly<Record<HolderKind, number>> = {
  manta: 1_000_000,
  parrotfish: 100_000,
  reef_fish: 0,
  whale_shark: 5_000_000,
};

/** What each kind is called, for a visitor to read and for Kotako to be told. */
export const HOLDER_NAMES: Readonly<Record<HolderKind, string>> = {
  manta: "manta",
  parrotfish: "parrotfish",
  reef_fish: "fish",
  whale_shark: "whale shark",
};

/** How many days the coin has to be held for a fish to reach each age. */
export const AGE_DAYS = [7, 30, 90] as const;

/** A holder's fish, as everyone watching is sent it. */
export interface HolderLook {
  kind: HolderKind;
  /** How many of the ages it has reached, from none. */
  age: number;
}

/** What a holder swims as for so many coins, or null for none at all. */
export const kindFor = (coins: number): HolderKind | null =>
  coins > 0
    ? (HOLDER_KINDS.findLast((kind) => coins >= HOLDS_LEAST[kind]) ?? null)
    : null;

/** How many of the ages a fish has reached in so many days. */
export const ageFor = (days: number): number =>
  AGE_DAYS.filter((least) => days >= least).length;

/** A holder, as the holder alone is told it. */
export interface WornHolder extends HolderLook {
  /** How many whole days the coin has been held, as far as the reef has seen. */
  days: number;
  coins: number;
}

/** What everyone else may see of a holder: never the coins, nor the days. */
export const seenOf = (holder: WornHolder | null): HolderLook | null =>
  holder === null ? null : { age: holder.age, kind: holder.kind };

/**
 * What a holder's wallet is asked to sign. It says what it is for, in words
 * a wallet shows, and `once` is made for this one asking, so that what is
 * signed is of no use a second time. It is no transaction.
 */
export const wordsToSign = (address: string, once: string): string =>
  [
    "Swim on Kotako's reef as this wallet's fish.",
    "",
    "This only shows that the wallet is yours. It is not a transaction, and it cannot move anything.",
    "",
    `Wallet: ${address}`,
    `Once: ${once}`,
  ].join("\n");

/** What goes between a page and the reef about a holder's wallet, both ways. */
export const WALLET_MESSAGE = "kotako:wallet";

/** What a page may ask about a wallet. */
export type WalletAsk =
  | { do: "begin" }
  | { do: "prove"; address: string; signature: string }
  | { do: "again"; pass: string }
  | { do: "forget" };

/** Sent to one viewer: how their asking about a wallet stands. */
export interface WalletMessage {
  type: typeof WALLET_MESSAGE;
  /** Something to be signed, once, or null when nothing is being asked for. */
  once: string | null;
  /** What the page may show next time in place of signing again. */
  pass: string | null;
  /** The holder they swim as now, or null while they swim as none. */
  holder: WornHolder | null;
  /** Why what was asked could not be done, if it could not. */
  why: string | null;
}
