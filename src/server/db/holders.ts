import { REAL_DAY_MS } from "../budget.ts";
import type { Held } from "../holders.ts";
import { HELD_FRESH_MS } from "../holders.ts";

/**
 * The wallets visitors have shown to be theirs, with how much of the reef's
 * coin each holds and since when. All of it but whose it is can be read by
 * anyone from Solana. Each is let go of once it holds nothing, or once its
 * visitor has long stopped coming.
 */

/** A wallet as it is kept. */
export interface HeldRow extends Held {
  /** When it was last asked after, in real time, whatever came of it. */
  askedAt: number;
}

interface SavedHeld extends Record<string, SqlStorageValue> {
  coins: number;
  most: number;
  since: number;
  falling: number;
  asked_at: number;
}

/** What is kept of a wallet, if anything is. */
export const loadHeld = (sql: SqlStorage, wallet: string): HeldRow | null => {
  const [saved] = sql
    .exec<SavedHeld>(
      "SELECT coins, most, since, falling, asked_at FROM holders WHERE wallet = ?",
      wallet
    )
    .toArray();

  return saved === undefined
    ? null
    : {
        askedAt: saved.asked_at,
        coins: saved.coins,
        falling: saved.falling === 1,
        most: saved.most,
        since: saved.since,
      };
};

/** Keeps what was read of a wallet, or lets go of one that holds nothing. */
export const saveHeld = (
  sql: SqlStorage,
  wallet: string,
  held: Held | null,
  real: number
): void => {
  if (held === null) {
    sql.exec("DELETE FROM holders WHERE wallet = ?", wallet);

    return;
  }

  sql.exec(
    `INSERT INTO holders (wallet, coins, most, since, falling, asked_at, seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (wallet) DO UPDATE SET
       coins = excluded.coins, most = excluded.most, since = excluded.since,
       falling = excluded.falling, asked_at = excluded.asked_at`,
    wallet,
    held.coins,
    held.most,
    held.since,
    held.falling ? 1 : 0,
    real,
    real
  );
};

/** Notes that a wallet was asked after, so that one that cannot be read waits its turn. */
export const markHeldAsked = (
  sql: SqlStorage,
  wallet: string,
  real: number
): void => {
  sql.exec("UPDATE holders SET asked_at = ? WHERE wallet = ?", real, wallet);
};

/** Notes that a wallet's visitor has come by. */
export const markHeldSeen = (
  sql: SqlStorage,
  wallet: string,
  real: number
): void => {
  sql.exec("UPDATE holders SET seen_at = ? WHERE wallet = ?", real, wallet);
};

/**
 * The wallet that has waited longest to be read again, if one is due: one
 * whose holder is here, or that was found down and may have sold, every few
 * minutes, and any other once a day.
 */
export const nextHeld = (
  sql: SqlStorage,
  here: readonly string[],
  real: number
): string | null => {
  const about = new Set(here);

  const waiting = sql
    .exec<{ wallet: string; falling: number; asked_at: number }>(
      "SELECT wallet, falling, asked_at FROM holders WHERE asked_at <= ? ORDER BY asked_at",
      real - HELD_FRESH_MS
    )
    .toArray();

  const due = waiting.find(
    ({ asked_at: askedAt, falling, wallet }) =>
      falling === 1 || about.has(wallet) || askedAt <= real - REAL_DAY_MS
  );

  return due?.wallet ?? null;
};

/** Lets go of the wallets whose visitors have not come since a moment. */
export const forgetHeld = (sql: SqlStorage, before: number): void => {
  sql.exec("DELETE FROM holders WHERE seen_at < ?", before);
};
