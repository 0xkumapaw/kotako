import { FISH_SPEED } from "./fish.ts";
import type { WornHolder } from "./holder.ts";
import type { Point } from "./map.ts";

/**
 * The pearl hunt, for visitors who hold the reef's coin. A few pearls a day
 * are hidden about the reef, one at a time, and the first holder's fish to
 * swim up to one has it: a small, fixed amount of SOL, sent to the wallet
 * the fish goes by.
 *
 * Where a pearl lies is the server's to know. A visitor who may look for one
 * is told how near they are getting, and is shown it only once their fish is
 * close enough to see it. Kotako is never told of any of it.
 */

/** How much of the coin a wallet has to hold to look for pearls. */
export const PEARL_HOLDS_LEAST = 1000;

/** How many days it has to have held the coin. */
export const PEARL_DAYS = 7;

/** How many days a wallet that has had a pearl waits for another. */
export const PEARL_REST_DAYS = 7;

/** How near a fish has to come to a pearl to have it, in map units. */
export const PEARL_REACH = 6;

/** How high over the sand a fish may be to have it, in metres: it has to come down to it. */
export const PEARL_REACH_HIGH = 1.2;

/** How near it has to be to see one, in map units. */
export const PEARL_SEEN = 45;

/** How near to a pearl a fish is, from furthest to nearest. */
export const HEATS = ["cold", "cool", "warm", "hot", "seen"] as const;

export type Heat = (typeof HEATS)[number];

/** Whether a word from outside says how near a pearl is. */
export const isHeat = (value: string): value is Heat =>
  HEATS.some((heat) => heat === value);

/** How near each is, in map units, from the nearest out. */
const WITHIN: readonly (readonly [Heat, number])[] = [
  ["seen", PEARL_SEEN],
  ["hot", 100],
  ["warm", 170],
  ["cool", 320],
];

/** How near to a pearl so far off is. */
export const heatAt = (distance: number): Heat =>
  WITHIN.find(([, reach]) => distance <= reach)?.[0] ?? "cold";

/** Whether a fish is getting nearer to a pearl, or further from it. */
export type Going = "warmer" | "colder" | null;

/**
 * How far nearer or further a fish has to have got in a second to be told
 * so, in map units: a good part of what it swims in one.
 */
const GOES_FROM = FISH_SPEED / 5;

/** Which way a fish is going that was so far off a while ago, and is so far now. */
export const goingFrom = (
  before: number,
  now: number,
  seconds: number
): Going => {
  const gained = before - now;

  if (Math.abs(gained) <= GOES_FROM * seconds) {
    return null;
  }

  return gained > 0 ? "warmer" : "colder";
};

/**
 * How near a fish came to a point on its way from one place to another,
 * which is nearer than either end may be.
 */
export const nearestOn = (from: Point, to: Point, point: Point): number => {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const length = x * x + y * y;

  const along =
    length === 0
      ? 0
      : Math.min(
          1,
          Math.max(
            0,
            ((point.x - from.x) * x + (point.y - from.y) * y) / length
          )
        );

  return Math.hypot(from.x + x * along - point.x, from.y + y * along - point.y);
};

/**
 * How a holder stands with the hunt: looking for a pearl, with none out just
 * now, holding too little, not for long enough, having had one lately, or
 * somewhere that has had the day's already.
 */
export const STANDINGS = [
  "hunting",
  "none",
  "few",
  "young",
  "had",
  "shared",
] as const;

export type Standing = (typeof STANDINGS)[number];

/** Whether a word from outside says how a holder stands. */
export const isStanding = (value: string): value is Standing =>
  STANDINGS.some((standing) => standing === value);

/** Whether what a wallet holds, and for how long, lets its fish look. */
export const mayHunt = ({
  coins,
  days,
}: WornHolder): "few" | "young" | null => {
  if (coins < PEARL_HOLDS_LEAST) {
    return "few";
  }

  return days < PEARL_DAYS ? "young" : null;
};

/** Sent to one viewer who swims as a holder: how their hunt is going. */
export interface PearlMessage {
  type: typeof PEARL_MESSAGE;
  standing: Standing;
  /** How near the nearest pearl is, while they are looking for one. */
  heat: Heat | null;
  going: Going;
  /** Where it lies, once their fish is near enough to see it. */
  at: Point | null;
  /** How much SOL the pearl they have this moment found comes to, or null. */
  found: number | null;
}

export const PEARL_MESSAGE = "kotako:pearl";
