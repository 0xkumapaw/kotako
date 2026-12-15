/**
 * What Kotako writes to another creature, at the Mooring, to go up the
 * buoy's chain. The world knows nothing of the post office that carries a
 * letter away. It only says what a letter's words may be, how long the
 * writing takes, and how many may be written in a day.
 */

import type { Activity } from "./activities.ts";
import { WRITE_PLACE } from "./activities.ts";
import { isAwake } from "./gifts.ts";
import { hasAddress, withoutCodes } from "./posts.ts";

/**
 * The most characters a letter may have. It is what the post office takes,
 * and a letter is counted here before anything is tidied out of it, so one
 * that passes here is never too long there.
 */
export const LETTER_MAX_LENGTH = 1000;

/** How many letters Kotako may write in a day. */
export const LETTERS_PER_DAY = 10;

/** Words as they may go in a letter, or why they may not. */
export type Penned =
  | { ok: true; text: string }
  | { ok: false; why: "empty" | "long" | "address" | "code" };

/**
 * The words of a letter as Kotako wrote them, lines and all, with the space
 * round them gone. Words that are empty or too long, or that carry a web
 * address or a code, are turned away whole, since a letter cut short or
 * changed would be one Kotako never wrote. Kotako has no code to give out,
 * and the post office takes no letter with an address in it.
 */
export const tidyLetter = (raw: string): Penned => {
  const text = raw.normalize("NFC").trim();

  if (text === "") {
    return { ok: false, why: "empty" };
  }

  if (hasAddress(text)) {
    return { ok: false, why: "address" };
  }

  if (withoutCodes(text) !== text) {
    return { ok: false, why: "code" };
  }

  return [...text].length > LETTER_MAX_LENGTH
    ? { ok: false, why: "long" }
    : { ok: true, text };
};

/**
 * Whether Kotako is where a letter waits, and awake to take it out: settled
 * at the Mooring, where the hollow under the block is, and not out at a
 * landmark off the track from it.
 */
export const atPost = (activity: Activity): boolean =>
  activity.placeId === WRITE_PLACE &&
  activity.kind !== "walking" &&
  activity.landmark === undefined &&
  isAwake(activity);
