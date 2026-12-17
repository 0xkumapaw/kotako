import { PEARL_REST_DAYS } from "../../world/pearl.ts";
import { REAL_DAY_MS } from "../budget.ts";
import type { Had, Hidden, Pearl } from "../pearls.ts";

/**
 * The pearls hidden about the reef: where each of a day's is, from when it
 * is there, and which wallet had it. Where they are is never sent to anyone
 * but a holder whose fish is by one.
 */

/** Whether a day's pearls have been hidden yet. */
const areHidden = (sql: SqlStorage, day: number): boolean =>
  sql
    .exec<{ count: number }>(
      "SELECT COUNT(*) AS count FROM pearls WHERE day = ?",
      day
    )
    .one().count > 0;

/** Hides a day's pearls, unless they have been already. */
export const keepHidden = (
  sql: SqlStorage,
  day: number,
  hide: () => readonly Hidden[]
): void => {
  if (areHidden(sql, day)) {
    return;
  }

  for (const { opensAt, x, y } of hide()) {
    sql.exec(
      "INSERT INTO pearls (day, x, y, opens_at) VALUES (?, ?, ?, ?)",
      day,
      x,
      y,
      opensAt
    );
  }
};

/** The pearls of a day that are there to be found at a moment, in real time. */
export const pearlsOut = (
  sql: SqlStorage,
  day: number,
  real: number
): Pearl[] =>
  sql
    .exec<{ id: number; x: number; y: number }>(
      `SELECT id, x, y FROM pearls
       WHERE day = ? AND opens_at <= ? AND found_at IS NULL ORDER BY id`,
      day,
      real
    )
    .toArray();

/** Who is after a pearl: the wallet their fish goes by, and where they are. */
export interface Finder {
  wallet: string;
  /** Who they are, as the server knows them for the day. */
  place: string;
}

/** Whether a wallet has had a pearl lately, and whether its place has had one today. */
export const hadBy = (
  sql: SqlStorage,
  { place, wallet }: Finder,
  day: number,
  real: number
): Had => {
  const had = sql
    .exec<{ place: number; wallet: number }>(
      `SELECT
         EXISTS (SELECT 1 FROM pearls WHERE wallet = ? AND found_at > ?) AS wallet,
         EXISTS (SELECT 1 FROM pearls WHERE place = ? AND day = ?) AS place`,
      wallet,
      real - PEARL_REST_DAYS * REAL_DAY_MS,
      place,
      day
    )
    .one();

  return { place: had.place === 1, wallet: had.wallet === 1 };
};

/**
 * Gives a pearl to whoever came up to it, unless it has gone, and notes that
 * so much is owed to their wallet for it. It says whether they had it. The
 * two are to be done as one, so that a pearl is never had without being
 * owed, nor owed twice.
 */
export const takePearl = (
  sql: SqlStorage,
  pearl: number,
  { place, wallet }: Finder,
  { lamports, real }: { lamports: number; real: number }
): boolean => {
  const taken = sql.exec(
    `UPDATE pearls SET wallet = ?, place = ?, found_at = ?
     WHERE id = ? AND found_at IS NULL`,
    wallet,
    place,
    real,
    pearl
  ).rowsWritten;

  if (taken === 0) {
    return false;
  }

  sql.exec(
    `INSERT INTO shells (gift, wallet, lamports, status, real_at, pearl)
     VALUES (?, ?, ?, 'owed', ?, 1)`,
    `pearl:${pearl}`,
    wallet,
    lamports,
    real
  );

  return true;
};

/**
 * Forgets where the pearls of the days before were found from, as nothing is
 * counted by that any more, and lets go of those from before a moment.
 */
export const prunePearls = (
  sql: SqlStorage,
  day: number,
  before: number
): void => {
  sql.exec("UPDATE pearls SET place = NULL WHERE day < ?", day);
  sql.exec("DELETE FROM pearls WHERE day < ?", before);
};
