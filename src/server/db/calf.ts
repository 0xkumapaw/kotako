import type { CalfEvent } from "../../world/calf.ts";
import { WATERS, isWaterId } from "../../world/calf.ts";
import type { WorldEvent } from "../../world/world.ts";
import type { Thought } from "../diary.ts";
import type { Spend } from "../mind/mind.ts";
import { spendColumns } from "./store.ts";

/**
 * What is on record of the whale's calf: the lines Kotako has written for
 * it, each turn its mind was given, and what happened to it, which is its
 * diary. The calf itself, as it is now, is kept with the other single rows
 * in `store.ts`.
 */

/** A line Kotako wrote for the calf. */
export interface Written {
  /** The call that wrote it. One call is one line. */
  callId: string;
  day: number;
  at: number;
  realAt: number;
  said: string;
}

/**
 * Puts a line in the queue for the calf. It is written with the action that
 * asked for it, so a line is queued exactly once however the turn then goes.
 */
export const queueCalfLine = (sql: SqlStorage, written: Written): void => {
  sql.exec(
    `INSERT OR IGNORE INTO calf_lines (call_id, day, at, real_at, said, status)
     VALUES (?, ?, ?, ?, ?, 'pending')`,
    written.callId,
    written.day,
    written.at,
    written.realAt,
    written.said
  );
};

/** A line the calf has yet to be handed. */
// A type alias, not an interface, so it fits the row type SQLite expects.
// oxlint-disable-next-line typescript/consistent-type-definitions
export type Waiting = {
  id: number;
  said: string;
};

/** The lines that are waiting for the calf, oldest first. */
export const waitingCalfLines = (sql: SqlStorage): Waiting[] =>
  sql
    .exec<Waiting>(
      "SELECT id, said FROM calf_lines WHERE status = 'pending' ORDER BY id"
    )
    .toArray();

/** Marks a line as handed to the calf, or as one it never will be. */
export const endCalfLine = (
  sql: SqlStorage,
  id: number,
  at: number,
  error: string | null = null
): void => {
  sql.exec(
    "UPDATE calf_lines SET status = ?, error = ?, told_at = ? WHERE id = ?",
    error === null ? "done" : "failed",
    error,
    at,
    id
  );
};

/** How many lines Kotako has written for the calf on one of its days. */
export const calfLinesOn = (sql: SqlStorage, day: number): number =>
  sql
    .exec<{ count: number }>(
      "SELECT COUNT(*) AS count FROM calf_lines WHERE day = ?",
      day
    )
    .one().count;

/** One turn the calf's mind was given, as it is kept. */
export interface CalfTurnRow {
  /** Kotako's day, which the calf's days are told by. */
  day: number;
  at: number;
  realAt: number;
  ok: boolean;
  error: string | null;
  /** How long it really took, in milliseconds. */
  ms: number;
  /** What it asked for, in a few words, if anything. */
  action: string | null;
  /** Whether the world let it. Null if nothing was asked for. */
  accepted: boolean | null;
  /** What it thought, if that was fit to keep. */
  thought: string | null;
  mood: number;
  energy: number;
  /** The water it was in. */
  water: string;
  spend: Spend | null;
}

const flag = (value: boolean | null): number | null =>
  value === null ? null : Number(value);

export const logCalfTurn = (sql: SqlStorage, row: CalfTurnRow): void => {
  sql.exec(
    `INSERT INTO calf_turns (
       day, at, real_at, ok, error, ms, action, accepted, thought, mood,
       energy, water, model, input_tokens, cached_tokens, output_tokens,
       reasoning_tokens, dollars
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    row.day,
    row.at,
    row.realAt,
    Number(row.ok),
    row.error,
    row.ms,
    row.action,
    flag(row.accepted),
    row.thought,
    row.mood,
    row.energy,
    row.water,
    ...spendColumns(row.spend)
  );
};

/** How many turns the calf has been given on one of Kotako's days. */
export const calfTurnsOn = (sql: SqlStorage, day: number): number =>
  sql
    .exec<{ count: number }>(
      "SELECT COUNT(*) AS count FROM calf_turns WHERE day = ?",
      day
    )
    .one().count;

/**
 * Everything the calf thought on one day, oldest first, as the diary takes
 * a day's thoughts. Its turns are numbered as they were kept.
 */
export const calfThoughtsOn = (sql: SqlStorage, day: number): Thought[] =>
  sql
    .exec<Thought>(
      `SELECT id AS heartbeat, day, at, water AS place, thought AS text,
              action, accepted, mood, energy
       FROM calf_turns WHERE day = ? AND thought IS NOT NULL ORDER BY id`,
      day
    )
    .toArray()
    // A water is kept by its id, and read back by its name.
    .map((thought) => ({
      ...thought,
      place: isWaterId(thought.place)
        ? WATERS[thought.place].name
        : thought.place,
    }));

/** The last few things the calf thought, oldest first. */
export const lastCalfThoughts = (sql: SqlStorage, limit: number): string[] =>
  sql
    .exec<{ thought: string }>(
      `SELECT thought FROM calf_turns
       WHERE thought IS NOT NULL ORDER BY id DESC LIMIT ?`,
      limit
    )
    .toArray()
    .map(({ thought }) => thought)
    .toReversed();

/**
 * Writes down what happened to the calf. A line it sang where Kotako could
 * make it out is marked to be told to Kotako.
 */
export const appendCalfEvents = (
  sql: SqlStorage,
  events: readonly CalfEvent[],
  heard = false
): void => {
  for (const event of events) {
    sql.exec(
      `INSERT INTO calf_events (at, kind, text, line, tell)
       VALUES (?, ?, ?, ?, ?)`,
      event.at,
      event.kind,
      event.text,
      event.line ?? null,
      Number(heard && event.kind === "said")
    );
  }
};

// A type alias, not an interface, so it fits the row type SQLite expects.
// oxlint-disable-next-line typescript/consistent-type-definitions
type EventRow = Pick<WorldEvent, "at" | "kind" | "text">;

/** What happened to the calf between two moments, oldest first. */
export const calfEventsBetween = (
  sql: SqlStorage,
  from: number,
  to: number
): WorldEvent[] =>
  sql
    .exec<EventRow>(
      `SELECT at, kind, text FROM calf_events
       WHERE at >= ? AND at < ? ORDER BY id`,
      from,
      to
    )
    .toArray();

/**
 * The last of what the two said to each other, oldest first, as the calf is
 * told it: what Kotako wrote for it, and what it sang.
 */
export const calfTalk = (sql: SqlStorage, limit: number): string[] =>
  sql
    .exec<{ kind: string; line: string }>(
      `SELECT kind, line FROM calf_events
       WHERE kind IN ('heard', 'said') AND line IS NOT NULL
       ORDER BY id DESC LIMIT ?`,
      limit
    )
    .toArray()
    .map(
      ({ kind, line }) =>
        `${kind === "heard" ? "Tako wrote" : "You sang"}: “${line}”`
    )
    .toReversed();

/** A line the calf sang that Kotako has yet to be told of. */
// A type alias, not an interface, so it fits the row type SQLite expects.
// oxlint-disable-next-line typescript/consistent-type-definitions
export type Song = {
  id: number;
  line: string;
};

/** The lines the calf sang within Kotako's hearing that Kotako has not been told. */
export const untoldSongs = (sql: SqlStorage): Song[] =>
  sql
    .exec<Song>(
      `SELECT id, line FROM calf_events
       WHERE tell = 1 AND told_at IS NULL AND line IS NOT NULL ORDER BY id`
    )
    .toArray();

export const markSongTold = (sql: SqlStorage, id: number, at: number): void => {
  sql.exec("UPDATE calf_events SET told_at = ? WHERE id = ?", at, id);
};
