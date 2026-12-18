import type { BuySize } from "../../world/wares.ts";
import type {
  TradeCause,
  TradeRow,
  TradeSide,
  TradeTotals,
  TradeTrouble,
  WorthRow,
} from "../pocket.ts";

/**
 * The swaps Kotako has made with the turtle, and what the pocket has come
 * to over time. A swap is written down when it is asked for, before
 * anything is done about it, and what came of it is written beside it
 * afterwards: so none is ever made twice, and none is lost.
 */

const COLUMNS = `id, day, at, real_at, side, cause, mint, shell, symbol,
  decimals, why, size, floor, target, status, lamports, raw, cost, trouble,
  practice, signature, done_at`;

/** A swap that is asked for, by Kotako or by a floor or target reached. */
export interface TradeAsked {
  /** The turn of Kotako's it came of, or null for one the turtle made unasked. */
  callId: string | null;
  day: number;
  at: number;
  realAt: number;
  side: TradeSide;
  cause: TradeCause;
  mint: string;
  shell: string;
  symbol: string | null;
  decimals: number;
  why: string | null;
  size: BuySize | null;
  floor: number | null;
  target: number | null;
}

/** Writes a swap down to be made. One that is already written is left be. */
export const queueTrade = (sql: SqlStorage, asked: TradeAsked): void => {
  sql.exec(
    `INSERT INTO trades (call_id, day, at, real_at, side, cause, mint, shell,
       symbol, decimals, why, size, floor, target)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (call_id) DO NOTHING`,
    asked.callId,
    asked.day,
    asked.at,
    asked.realAt,
    asked.side,
    asked.cause,
    asked.mint,
    asked.shell,
    asked.symbol,
    asked.decimals,
    asked.why,
    asked.size,
    asked.floor,
    asked.target
  );
};

/** The swaps still to be made, oldest first. */
export const waitingTrades = (sql: SqlStorage): TradeRow[] =>
  sql
    .exec<TradeRow>(
      `SELECT ${COLUMNS} FROM trades WHERE status = 'waiting' ORDER BY id`
    )
    .toArray();

/** What came of a swap. */
export type TradeEnd =
  | { made: true; lamports: number; raw: string; cost: number | null }
  | { made: false; trouble: TradeTrouble };

/** Writes down what came of a swap, and when. */
export const endTrade = (
  sql: SqlStorage,
  id: number,
  end: TradeEnd,
  realAt: number
): void => {
  if (end.made) {
    sql.exec(
      `UPDATE trades
       SET status = 'made', lamports = ?, raw = ?, cost = ?, done_at = ?
       WHERE id = ?`,
      end.lamports,
      end.raw,
      end.cost,
      realAt,
      id
    );

    return;
  }

  sql.exec(
    "UPDATE trades SET status = 'failed', trouble = ?, done_at = ? WHERE id = ?",
    end.trouble,
    realAt,
    id
  );
};

/**
 * Forgets a swap altogether. It is for one the turtle tried unasked and
 * could not make: it is tried again when the shell is next priced, and
 * nobody is told of the tries.
 */
export const dropTrade = (sql: SqlStorage, id: number): void => {
  sql.exec("DELETE FROM trades WHERE id = ?", id);
};

/** The swaps that are over and that Kotako has not been told of, oldest first. */
export const untoldTrades = (sql: SqlStorage): TradeRow[] =>
  sql
    .exec<TradeRow>(
      `SELECT ${COLUMNS} FROM trades
       WHERE status != 'waiting' AND told_at IS NULL ORDER BY id`
    )
    .toArray();

export const markTradeTold = (
  sql: SqlStorage,
  id: number,
  at: number
): void => {
  sql.exec("UPDATE trades SET told_at = ? WHERE id = ?", at, id);
};

/**
 * How many swaps Kotako has asked for on a day, made or still to be made.
 * One that came to nothing is not counted, and neither is one the turtle
 * made unasked.
 */
export const tradesAskedOn = (sql: SqlStorage, day: number): number =>
  sql
    .exec<{ count: number }>(
      `SELECT COUNT(*) AS count FROM trades
       WHERE day = ? AND cause = 'asked' AND status != 'failed'`,
      day
    )
    .one().count;

/** The latest swaps that are over, newest first. */
export const latestTrades = (sql: SqlStorage, most: number): TradeRow[] =>
  sql
    .exec<TradeRow>(
      `SELECT ${COLUMNS} FROM trades WHERE status != 'waiting'
       ORDER BY id DESC LIMIT ?`,
      most
    )
    .toArray();

/** What all the swaps that were made come to. */
export const tradeTotals = (sql: SqlStorage): TradeTotals =>
  sql
    .exec<TradeTotals>(
      `SELECT
         COUNT(*) AS made,
         COALESCE(SUM(IIF(side = 'sell', lamports - cost, 0)), 0) AS realised,
         COALESCE(SUM(side = 'sell' AND lamports > cost), 0) AS wins,
         COALESCE(SUM(side = 'sell' AND lamports < cost), 0) AS losses
       FROM trades WHERE status = 'made'`
    )
    .one();

/** Writes down what the pocket came to at a moment. */
export const noteWorth = (
  sql: SqlStorage,
  realAt: number,
  lamports: number
): void => {
  sql.exec(
    `INSERT INTO pocket_worth (real_at, lamports) VALUES (?, ?)
     ON CONFLICT (real_at) DO UPDATE SET lamports = excluded.lamports`,
    realAt,
    lamports
  );
};

/** What the pocket has come to over time, oldest first, the latest of it. */
export const worthLine = (sql: SqlStorage, most: number): WorthRow[] =>
  sql
    .exec<WorthRow>(
      `SELECT real_at, lamports FROM pocket_worth
       ORDER BY real_at DESC LIMIT ?`,
      most
    )
    .toArray()
    .toReversed();
