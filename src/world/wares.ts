import type { PlaceId } from "./map.ts";

/**
 * What the turtle carries: shells from other reefs, which Kotako can swap
 * sand dollars for at the Pass and swap back again. The world knows nothing
 * of what a shell is anywhere else. It says only where a swap is done, how
 * long it takes, what a swap has to say for itself, and what each shell is
 * called.
 */

/** Where the turtle comes through, and so where a swap is done. */
export const TRADE_PLACE: PlaceId = "pass";

/** How much of the pocket a swap may put into one shell, by the word for it. */
export const BUY_SIZES = ["small", "middle", "full"] as const;

export type BuySize = (typeof BUY_SIZES)[number];

/** The share of everything the pocket is worth that each size comes to. */
export const SIZE_SHARES: Readonly<Record<BuySize, number>> = {
  full: 0.1,
  middle: 0.05,
  small: 0.025,
};

const SIZE_NAMES = new Set<string>(BUY_SIZES);

export const isBuySize = (size: string): size is BuySize =>
  SIZE_NAMES.has(size);

/**
 * How far under what was paid a floor may be set, in whole percent. A floor
 * is where the turtle takes a shell back without being asked, so that a
 * shell that goes on falling is let go of.
 */
export const FLOOR_LEAST = 5;
export const FLOOR_MOST = 60;

/** How far over what was paid a target may be set, in whole percent. */
export const TARGET_LEAST = 10;
export const TARGET_MOST = 1000;

/** The most Kotako may write of why a swap was made, in characters. */
export const WHY_MAX_LENGTH = 140;

/** Whether a floor is one that can be set. */
export const isFloor = (floor: number): boolean =>
  Number.isInteger(floor) && floor >= FLOOR_LEAST && floor <= FLOOR_MOST;

/** Whether a target is one that can be set. */
export const isTarget = (target: number): boolean =>
  Number.isInteger(target) && target >= TARGET_LEAST && target <= TARGET_MOST;

/** How a shell looks, which is the first half of what it is called. */
const LOOKS = [
  "spotted",
  "banded",
  "pink",
  "pale",
  "ribbed",
  "speckled",
  "golden",
  "dusky",
  "striped",
  "pearly",
  "mossy",
  "rosy",
  "inky",
  "sandy",
  "glassy",
  "knobbly",
] as const;

/** The kind of shell it is, which is the second half. */
const KINDS = [
  "cowrie",
  "whelk",
  "cockle",
  "limpet",
  "conch",
  "scallop",
  "periwinkle",
  "murex",
  "triton",
  "cone",
  "auger",
  "nerite",
  "turban",
  "olive",
  "wentletrap",
  "topshell",
] as const;

/** How many names there are to go round. */
export const SHELL_NAMES = LOOKS.length * KINDS.length;

const HASH_STEP = 31;

/** The largest prime under two to the thirty-second, which keeps the sum whole. */
const HASH_ROOM = 4_294_967_291;

/** A number worked out from some text, the same every time for the same text. */
const numberOf = (text: string): number => {
  let hash = 0;

  for (const letter of text) {
    hash = (hash * HASH_STEP + (letter.codePointAt(0) ?? 0)) % HASH_ROOM;
  }

  return hash;
};

/**
 * What a shell is called, worked out from the address of what it is
 * elsewhere, so that the same thing is the same shell on every visit. The
 * turn says how many names along to go when the first is taken: two things
 * may come to one name, and Kotako has to be able to tell them apart.
 */
export const shellNameOf = (address: string, turn = 0): string => {
  const index = (numberOf(address) + turn) % SHELL_NAMES;
  const look = LOOKS[index % LOOKS.length] ?? LOOKS[0];
  const kind = KINDS[Math.floor(index / LOOKS.length)] ?? KINDS[0];

  return `${look} ${kind}`;
};

/**
 * A shell's name as it is looked up: in small letters, with one space
 * between its words, so that a name written a little differently is still
 * found.
 */
export const tidyShellName = (name: string): string =>
  name.trim().toLowerCase().replaceAll(/\s+/gu, " ");
