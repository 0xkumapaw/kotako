import type { HolderLook } from "./holder.ts";
import { HOLDER_NAMES } from "./holder.ts";
import type { Point } from "./map.ts";
import { MAP_HEIGHT, MAP_WIDTH, PLACES } from "./map.ts";
import { hashUnit } from "./random.ts";

/**
 * The fish visitors swim as. A visitor who wants to can be a fish on the
 * reef for as long as their page is open: they steer it, or tap where to
 * swim, or tap Kotako to follow it, and they can blow bubbles, do a loop, nudge Kotako or
 * leave it a bit of sea glass. Everyone watching sees every fish.
 *
 * A fish is not part of the world, which runs the same with none: it is kept
 * by the server only while its visitor is there, and never saved. Like a
 * crawl of Kotako's, a swim is sent as where it set off from, where it is
 * going and when it set off, and every viewer works out where the fish is
 * from that, with the same code.
 *
 * A fish has no name and says nothing. All Kotako is told of one is what it
 * did, in the world's own words.
 */

/** What a fish can do besides swimming. */
export const GESTURES = ["bubbles", "loop", "nudge", "glass"] as const;

export type Gesture = (typeof GESTURES)[number];

/** Whether a word from outside names a gesture. */
export const isGesture = (value: string): value is Gesture =>
  GESTURES.some((gesture) => gesture === value);

/** The most fish there may be on the reef at once. */
export const FISH_MOST = 30;

/** How far a fish swims in a second, in map units: a good deal quicker than Kotako crawls. */
export const FISH_SPEED = 14;

/** How near Kotako a fish has to be to be with it, in map units. */
export const NEAR_KOTAKO = 25;

/** How many map units there are in a metre, which is what heights are in. */
const UNITS_A_METRE = 5;

/** How far a fish rises or sinks in a second, in metres. */
export const RISE_SPEED = 2;

/** How high a fish may rise, in metres over where fish keep by the sand. */
export const HIGHEST = 8;

/**
 * How far from the middle of the Shallows there is no rising, as the top of
 * the water is just over a fish there, and how far off it is as deep as
 * anywhere, in map units.
 */
const SHALLOW_WITHIN = 115;
const DEEP_FROM = 170;

/** How far from Kotako a fish that follows it keeps, nearest and furthest, in map units. */
const FOLLOW_REACH: readonly [number, number] = [7, 11];

/** How long a fish must leave between one swim and the next, in real time. */
export const SWIM_REST_MS = 1000;

/**
 * How many times a fish that is being steered may be turned in so long, in
 * real time. A visitor with the keys or a stick turns all the while, and is
 * held only to what a hand could ask for.
 */
export const STEERS_MOST = 80;
export const STEERS_WINDOW_MS = 10_000;

/** How long a fish must leave between one gesture and the next, in real time. */
export const GESTURE_REST_MS = 4000;

/** How many bits of sea glass one visitor may leave in a day. */
export const GLASS_PER_DAY = 3;

/** How long a gesture is seen for, in world time. */
export const GESTURE_SHOWN_MS = 3000;

/**
 * How a fish is rising or sinking: from how high to how high, in metres over
 * where fish keep by the sand, and the world time it began to. It goes on
 * beside its swim over the map, and neither waits for the other.
 */
export interface Rise {
  from: number;
  to: number;
  at: number;
}

/** A fish down where fish keep by the sand. */
export const LOW: Rise = { at: 0, from: 0, to: 0 };

/** A visitor's fish, as everyone watching is sent it. */
export interface VisitorFish {
  /** What tells this fish from the others while it is on the reef. */
  id: string;
  /** Its colour, as a turn round the colour wheel, from 0 to 1. */
  hue: number;
  /** Which of the patterns it wears. */
  pattern: number;
  /** What it swims as for a holder of the reef's coin, or null for anyone else. */
  holder: HolderLook | null;
  /** Where it set off from. */
  from: Point;
  /** Where it is going. Where it follows Kotako, where it set off towards. */
  to: Point;
  /** The world time it set off. */
  setOff: number;
  /** How it is rising or sinking. */
  rise: Rise;
  /** Whether it is following Kotako, and not going anywhere of its own. */
  follows: boolean;
  /** The last thing it did besides swimming, and when, in world time. */
  gesture: { kind: Gesture; at: number } | null;
}

/** How many patterns a fish may wear. */
export const PATTERNS = 4;

/** The colour and pattern a visitor's fish wears. */
export interface FishLook {
  hue: number;
  pattern: number;
}

/**
 * The colour and pattern a visitor's fish wears. It comes from who the
 * visitor is, so a visitor who comes back is the same fish.
 */
export const lookOf = (visitor: string): FishLook => {
  let seed = 0;

  for (const character of visitor) {
    seed = Math.imul(seed, 31) + (character.codePointAt(0) ?? 0);
  }

  return {
    hue: hashUnit(seed, 1),
    pattern: Math.floor(hashUnit(seed, 2) * PATTERNS),
  };
};

/** A point kept on the map. */
export const onMap = (point: Point): Point => ({
  x: Math.min(MAP_WIDTH, Math.max(0, point.x)),
  y: Math.min(MAP_HEIGHT, Math.max(0, point.y)),
});

/** How many map units round a fish's own number is turned into a place beside Kotako. */
const FISH_SEED = 4111;

/** A number for a fish's id, which tells one fish's chance from another's. */
const seedOf = (id: string): number => {
  let seed = FISH_SEED;

  for (const character of id) {
    seed = Math.imul(seed, 33) + (character.codePointAt(0) ?? 0);
  }

  return seed;
};

/**
 * Where beside Kotako a fish that follows it keeps: a spot of its own, so
 * that a crowd of followers spreads out round Kotako and does not pile up.
 */
export const besideKotako = (id: string, kotako: Point): Point => {
  const seed = seedOf(id);
  const angle = hashUnit(seed, 1) * Math.PI * 2;
  const [near, far] = FOLLOW_REACH;
  const reach = near + hashUnit(seed, 2) * (far - near);

  return onMap({
    x: kotako.x + Math.cos(angle) * reach,
    y: kotako.y + Math.sin(angle) * reach,
  });
};

/**
 * Where a fish is at a moment. It swims straight from where it set off to
 * where it is going, at its own speed, and stays there. One that follows
 * Kotako swims to its spot beside Kotako, given where Kotako is then, and
 * keeps up with it after, as it swims faster than Kotako crawls.
 */
export const fishAt = (fish: VisitorFish, at: number, kotako: Point): Point => {
  const to = fish.follows ? besideKotako(fish.id, kotako) : fish.to;
  const length = Math.hypot(to.x - fish.from.x, to.y - fish.from.y);
  const seconds = (at - fish.setOff) / 1000;

  const done =
    length === 0
      ? 1
      : Math.min(1, Math.max(0, (seconds * FISH_SPEED) / length));

  return {
    x: fish.from.x + (to.x - fish.from.x) * done,
    y: fish.from.y + (to.y - fish.from.y) * done,
  };
};

/** How high a fish may be over a point on the map, in metres. */
export const roofAt = (point: Point): number => {
  const { x, y } = PLACES.shallows;
  const off = Math.hypot(point.x - x, point.y - y);
  const share = (off - SHALLOW_WITHIN) / (DEEP_FROM - SHALLOW_WITHIN);

  return HIGHEST * Math.min(1, Math.max(0, share));
};

/** How high a fish is at a moment, in metres over where fish keep by the sand. */
export const highAt = (
  fish: VisitorFish,
  at: number,
  kotako: Point
): number => {
  const { at: since, from, to } = fish.rise;
  const risen = (Math.max(0, at - since) / 1000) * RISE_SPEED;

  const high =
    to > from ? Math.min(to, from + risen) : Math.max(to, from - risen);

  return Math.min(high, roofAt(fishAt(fish, at, kotako)));
};

/** A fish's rise from how high it is at a moment, to how high it is to be: there, with nothing named. */
export const risingTo = (
  fish: VisitorFish,
  at: number,
  kotako: Point,
  high: number | null
): Rise => {
  const from = highAt(fish, at, kotako);

  return { at, from, to: high ?? from };
};

/** Whether a fish is near Kotako at a moment, and not far over its head. */
export const isNearKotako = (
  fish: VisitorFish,
  at: number,
  kotako: Point
): boolean => {
  const here = fishAt(fish, at, kotako);

  const over = highAt(fish, at, kotako) * UNITS_A_METRE;

  return Math.hypot(here.x - kotako.x, here.y - kotako.y, over) <= NEAR_KOTAKO;
};

/** The colours a fish may be called by, round the colour wheel from red. */
const COLOURS = [
  "red",
  "orange",
  "yellow",
  "green",
  "green",
  "teal",
  "blue",
  "blue",
  "violet",
  "pink",
] as const;

/** What a fish's colour is called, for Kotako and for the diary. */
export const colourOf = (hue: number): string =>
  COLOURS[Math.floor((((hue % 1) + 1) % 1) * COLOURS.length)] ?? "red";

/**
 * What a fish is called by its looks, for Kotako and for the diary: its
 * colour, and what kind of fish it is where that is something to see.
 */
export const nameOfFish = (hue: number, holder: HolderLook | null): string =>
  `${colourOf(hue)} ${holder === null ? "fish" : HOLDER_NAMES[holder.kind]}`;

/** What the world says a fish did, for Kotako and for the diary. */
export const GESTURE_WORDS: Readonly<Record<Gesture, string>> = {
  bubbles: "blew bubbles at you",
  glass: "left you a bit of sea glass",
  loop: "did a loop by you",
  nudge: "nudged you",
};

/** Sent to every viewer when the fish change: all of them, as they are. */
export interface FishMessage {
  type: "kotako:fish";
  fish: VisitorFish[];
}

export const FISH_MESSAGE = "kotako:fish";

/** Sent to one viewer: which of the fish is theirs, or that they have none. */
export interface YouMessage {
  type: "kotako:you";
  id: string | null;
  /** Why what they last asked of their fish could not be done, if it could not. */
  why: string | null;
  /** How many more bits of sea glass they may leave today, while they are a fish. */
  glass: number | null;
}

export const YOU_MESSAGE = "kotako:you";

/** What a viewer may ask of their fish. */
export type FishAsk =
  | { do: "join" }
  | { do: "leave" }
  | { do: "swim"; to: Point }
  /** `high` is how high it is to rise or sink to, or null to stay as high as it is. */
  | { do: "steer"; to: Point; high: number | null }
  | { do: "follow" }
  | { do: Gesture };

/** What a viewer's asking is sent as. */
export const ASK_MESSAGE = "kotako:ask";
