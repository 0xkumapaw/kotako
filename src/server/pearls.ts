import { fishAt, highAt, onMap } from "../world/fish.ts";
import type { VisitorFish } from "../world/fish.ts";
import type { WornHolder } from "../world/holder.ts";
import { PLACES, PLACE_IDS } from "../world/map.ts";
import type { PlaceId, Point } from "../world/map.ts";
import {
  PEARL_MESSAGE,
  PEARL_REACH,
  PEARL_REACH_HIGH,
  PEARL_REST_DAYS,
  goingFrom,
  heatAt,
  mayHunt,
  nearestOn,
} from "../world/pearl.ts";
import type { PearlMessage, Standing } from "../world/pearl.ts";
import { REAL_DAY_MS } from "./budget.ts";
import { SHELL_SOL_MIN } from "./jobs/shell.ts";

/**
 * What the server makes of the pearl hunt: how many pearls there are in a
 * day and how much each is, where they are hidden and when, and how near a
 * holder's fish is to one.
 *
 * It is all rule, as a shell back for a kept gift is, and the pearls are
 * sent the way shells are, from the same small wallet. How much a pearl is
 * and how many there are is set by whoever runs the reef. Nothing a visitor
 * sends can change either, and where one is sent is the wallet that signed.
 */

/** How long a pearl is kept account of, in days: a little longer than its finder waits for another. */
export const PEARL_LOG_DAYS = PEARL_REST_DAYS + 1;

/** How often the wallet pearls are sent from is looked in, in real time. */
export const PURSE_EVERY_MS = 5 * 60 * 1000;

/** How long a pearl that was found may be owed before it lapses, in real time. */
export const PEARL_KEPT_MS = 7 * REAL_DAY_MS;

/** How far back a fish's way is looked at, to say which way it is going, in ms. */
const LOOK_BACK_MS = 2000;

export interface PearlSettings {
  /** How much a pearl is, in SOL. */
  sol: number;
  /** How many are hidden in a day. */
  aDay: number;
}

/** How many times in a day pearls may go round all the places of the reef. */
const ROUNDS_MOST = 3;

/** The most pearls there may be in a day. */
export const PEARLS_MOST = PLACE_IDS.length * ROUNDS_MOST;

/**
 * The settings for pearls, or null on a reef with no hunt: one where either
 * is left out, or is not something a hunt can be made of.
 */
export const readPearlSettings = (
  sol: string | undefined,
  aDay: string | undefined
): PearlSettings | null => {
  const each = Number(sol ?? "");
  const most = Number(aDay ?? "");

  const fit =
    each >= SHELL_SOL_MIN &&
    Number.isFinite(each) &&
    Number.isInteger(most) &&
    most > 0 &&
    most <= PEARLS_MOST;

  return fit ? { aDay: most, sol: each } : null;
};

/** A pearl as it is hidden: where, and from when it is there to be found. */
export interface Hidden extends Point {
  opensAt: number;
}

/** How far from the place it is hidden about a pearl lies, in map units. */
const NEAREST_PLACE = 30;
const FURTHEST_PLACE = 110;

/** Chance, as a number from 0 up to 1. */
export type Chance = () => number;

/** The places of the reef in an order left to chance. */
const shuffled = (chance: Chance): PlaceId[] =>
  PLACE_IDS.map((id) => ({ at: chance(), id }))
    .toSorted((one, other) => one.at - other.at)
    .map(({ id }) => id);

/**
 * Hides a day's pearls. The day is shared out evenly between them, and each
 * is let go at some moment of its own share, so that whoever is up when the
 * day begins does not have them all. They go round every place of the reef
 * before one is come back to, and each time round is in an order of its own.
 *
 * Chance is handed in, as it has to be chance nobody can work out: the
 * world's own comes from its seed, which every viewer is sent.
 */
export const hidePearls = (
  aDay: number,
  dayStart: number,
  chance: Chance
): Hidden[] => {
  const share = REAL_DAY_MS / aDay;

  return Array.from({ length: ROUNDS_MOST }, () => shuffled(chance))
    .flat()
    .slice(0, aDay)
    .map((id, index) => {
      const round = chance() * Math.PI * 2;
      const reach = NEAREST_PLACE + chance() * (FURTHEST_PLACE - NEAREST_PLACE);

      return {
        ...onMap({
          x: PLACES[id].x + Math.cos(round) * reach,
          y: PLACES[id].y + Math.sin(round) * reach,
        }),
        opensAt: Math.floor(dayStart + (index + chance()) * share),
      };
    });
};

/** A pearl that is there to be found. */
export interface Pearl extends Point {
  id: number;
}

/** The moments a fish's way is looked at between, in world time, and where Kotako is. */
export interface Span {
  since: number;
  at: number;
  kotako: Point;
}

/**
 * The pearl a fish has come up to since it was last looked at, if any. Its
 * whole way is gone over, and not only where it has got to: a fish swims
 * further between one look and the next than it has to be near to have one.
 */
export const reached = <Found extends Pearl>(
  pearls: readonly Found[],
  fish: VisitorFish,
  { at, kotako, since }: Span
): Found | null => {
  const began = Math.max(since, fish.setOff);
  const from = fishAt(fish, began, kotako);
  const to = fishAt(fish, at, kotako);

  const high = Math.min(highAt(fish, began, kotako), highAt(fish, at, kotako));

  if (high > PEARL_REACH_HIGH) {
    return null;
  }

  return (
    pearls.find((pearl) => nearestOn(from, to, pearl) <= PEARL_REACH) ?? null
  );
};

/** What is known of a holder's hunting: what their wallet and their place have had. */
export interface Had {
  /** Whether their wallet has had a pearl too lately for another. */
  wallet: boolean;
  /** Whether a pearl has gone to where they are coming from today. */
  place: boolean;
}

/** How a holder stands, before it is asked how near they are to anything. */
export const standingOf = (
  holder: WornHolder,
  had: Had,
  out: number
): Standing => {
  const barred = mayHunt(holder);

  if (barred !== null) {
    return barred;
  }

  if (had.wallet || had.place) {
    return had.wallet ? "had" : "shared";
  }

  return out === 0 ? "none" : "hunting";
};

/** Word to a holder who is not looking for a pearl, or has this moment found one. */
export const tellStanding = (
  standing: Standing,
  found: number | null = null
): PearlMessage => ({
  at: null,
  found,
  going: null,
  heat: null,
  standing,
  type: PEARL_MESSAGE,
});

/** Word to a holder who is looking: how near the nearest pearl is to their fish. */
export const tellHunt = (
  pearls: readonly Point[],
  fish: VisitorFish,
  at: number,
  kotako: Point
): PearlMessage => {
  const here = fishAt(fish, at, kotako);
  const was = Math.max(at - LOOK_BACK_MS, fish.setOff);
  const before = fishAt(fish, was, kotako);

  const [nearest] = pearls
    .map((pearl) => ({
      off: Math.hypot(pearl.x - here.x, pearl.y - here.y),
      pearl,
    }))
    .toSorted((one, other) => one.off - other.off);

  if (nearest === undefined) {
    return tellStanding("none");
  }

  const { off, pearl } = nearest;
  const heat = heatAt(off);

  return {
    ...tellStanding("hunting"),
    at: heat === "seen" ? { x: pearl.x, y: pearl.y } : null,
    going: goingFrom(
      Math.hypot(pearl.x - before.x, pearl.y - before.y),
      off,
      (at - was) / 1000
    ),
    heat,
  };
};
